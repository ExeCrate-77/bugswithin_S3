/*
  Reactor Room: Hold the Core
  Arduino Uno. Everything is timed with millis(), so nothing blocks.

  Wiring (every LED has a 220 ohm resistor in series, long leg toward the pin):
    A0   pot wiper (pot ends to 5V and GND)
    D2   VENT button      other leg to GND
    D3   COOLANT button   other leg to GND
    D4   RESET button     other leg to GND   (also starts a round)
    D5   green LED   pressure OK
    D6   amber LED   pressure drifting
    D7   red LED     pressure critical
    D8   fault LED 1
    D9   fault LED 2
    D10  fault LED 3
    D11  piezo buzzer, other leg to GND

  Serial monitor at 9600 baud logs every event, so an organizer can record results.
*/

// ---------------------------------------------------------------- pins
const uint8_t PIN_POT = A0;
const uint8_t PIN_BTN[3] = {2, 3, 4};       // 0 = VENT, 1 = COOLANT, 2 = RESET
const uint8_t PIN_P_GREEN = 5;
const uint8_t PIN_P_AMBER = 6;
const uint8_t PIN_P_RED = 7;
const uint8_t PIN_FAULT[3] = {8, 9, 10};
const uint8_t PIN_BUZZER = 11;

const char* const ACTION_NAME[3] = {"VENT", "COOLANT", "RESET"};

// Which button answers which fault LED. Print this as the team's legend card.
// Default: LED 1 = COOLANT, LED 2 = RESET, LED 3 = VENT.
const uint8_t FAULT_TO_ACTION[3] = {1, 2, 0};

// ---------------------------------------------------------------- rules
const unsigned long GAME_MS = 75000UL;      // round length
const uint8_t FAULTS_TO_CLEAR = 5;
const uint8_t MAX_STRIKES = 3;              // third strike = meltdown
const unsigned long RESPONSE_MS = 2000UL;   // time to answer a fault
const unsigned long CRITICAL_MS = 3000UL;   // red this long = one strike

// Gap before each fault. Later faults arrive faster.
const unsigned long GAP_MIN[5] = {11000UL, 10000UL, 8000UL, 5000UL, 3000UL};
const unsigned long GAP_MAX[5] = {16000UL, 14000UL, 12000UL, 9000UL, 6000UL};

// Pressure bands on a 0-100 scale.
const int GREEN_LO = 35, GREEN_HI = 65;
const int AMBER_LO = 20, AMBER_HI = 80;     // outside this = red

// ---------------------------------------------------------------- state
enum { IDLE, COUNTDOWN, RUNNING, WIN, MELTDOWN, TIMEOUT };

uint8_t state = IDLE;
unsigned long stateStart = 0;
unsigned long gameStart = 0;

uint8_t strikes = 0;
uint8_t cleared = 0;
uint8_t issued = 0;

bool faultActive = false;
uint8_t activeFault = 0;
unsigned long faultDeadline = 0;
unsigned long nextFaultAt = 0;

int pressure = 50;                          // 0-100, pot plus drift
float drift = 0;
unsigned long lastDriftAt = 0;
unsigned long redSince = 0;
unsigned long lastRedBeep = 0;
unsigned long strikeFlashUntil = 0;

bool btnDown[3] = {false, false, false};
unsigned long btnT[3] = {0, 0, 0};
bool edge[3] = {false, false, false};       // true for one loop after a press

long lastToneSlot = -1;
long lastStep = -1;

// ---------------------------------------------------------------- helpers
void setFaultLeds(bool on) {
  for (uint8_t i = 0; i < 3; i++) digitalWrite(PIN_FAULT[i], on ? HIGH : LOW);
}

void setPressureLeds(bool g, bool a, bool r) {
  digitalWrite(PIN_P_GREEN, g ? HIGH : LOW);
  digitalWrite(PIN_P_AMBER, a ? HIGH : LOW);
  digitalWrite(PIN_P_RED, r ? HIGH : LOW);
}

uint8_t zone() {                            // 0 green, 1 amber, 2 red
  if (pressure >= GREEN_LO && pressure <= GREEN_HI) return 0;
  if (pressure >= AMBER_LO && pressure <= AMBER_HI) return 1;
  return 2;
}

void showPressure(unsigned long now) {
  if (now < strikeFlashUntil) {             // all three flash on a strike
    setPressureLeds(true, true, true);
    return;
  }
  uint8_t z = zone();
  setPressureLeds(z == 0, z == 1, z == 2);
}

void updateButtons(unsigned long now) {
  for (uint8_t i = 0; i < 3; i++) {
    edge[i] = false;
    bool down = digitalRead(PIN_BTN[i]) == LOW;     // pull-ups: pressed = LOW
    if (down != btnDown[i] && now - btnT[i] >= 25) { // 25 ms debounce
      btnDown[i] = down;
      btnT[i] = now;
      if (down) edge[i] = true;
    }
  }
}

void updatePressure(unsigned long now) {
  static float smooth = -1;
  int raw = analogRead(PIN_POT);
  if (smooth < 0) smooth = raw;
  smooth += 0.3f * (raw - smooth);
  int potPct = map((long)smooth, 0, 1023, 0, 100);

  if (state == RUNNING) {
    // The core wanders on its own, a little more as the round goes on,
    // so the pressure operator has to keep nudging the pot.
    if (now - lastDriftAt >= 200) {
      lastDriftAt = now;
      float amp = 2.0f + 4.0f * (float)(now - gameStart) / (float)GAME_MS;
      drift += (random(-100, 101) / 100.0f) * amp;
      drift = constrain(drift, -30.0f, 30.0f);
    }
  } else {
    drift = 0;
  }
  pressure = constrain(potPct + (int)drift, 0, 100);
}

void scheduleNext(unsigned long now) {
  uint8_t idx = issued < 4 ? issued : 4;
  nextFaultAt = now + (unsigned long)random((long)GAP_MIN[idx], (long)GAP_MAX[idx] + 1);
}

// ---------------------------------------------------------------- game flow
void endGame(uint8_t result, unsigned long now) {
  state = result;
  stateStart = now;
  lastToneSlot = -1;
  faultActive = false;
  setFaultLeds(false);
  noTone(PIN_BUZZER);

  Serial.print(F("RESULT "));
  Serial.print(result == WIN ? F("WIN") : result == MELTDOWN ? F("MELTDOWN") : F("TIMEOUT"));
  Serial.print(F(" elapsed_ms="));
  Serial.print(now - gameStart);
  Serial.print(F(" cleared="));
  Serial.print(cleared);
  Serial.print(F(" strikes="));
  Serial.println(strikes);
}

// Returns true if this strike ended the game.
bool strike(unsigned long now, const __FlashStringHelper* why) {
  strikes++;
  strikeFlashUntil = now + 250;
  tone(PIN_BUZZER, 220, 250);
  Serial.print(F("STRIKE "));
  Serial.print(strikes);
  Serial.print(F(" "));
  Serial.println(why);
  if (strikes >= MAX_STRIKES) {
    endGame(MELTDOWN, now);
    return true;
  }
  return false;
}

void startFault(unsigned long now) {
  activeFault = random(3);
  faultActive = true;
  faultDeadline = now + RESPONSE_MS;
  issued++;
  Serial.print(F("FAULT "));
  Serial.print(activeFault + 1);
  Serial.print(F(" needs "));
  Serial.println(ACTION_NAME[FAULT_TO_ACTION[activeFault]]);
}

void clearFault(unsigned long now) {
  faultActive = false;
  setFaultLeds(false);
  cleared++;
  drift *= 0.5f;                            // a good response steadies the core
  tone(PIN_BUZZER, 1047, 100);
  Serial.print(F("CLEARED "));
  Serial.println(cleared);
  scheduleNext(now);
}

void dropFault(unsigned long now) {         // a missed fault does not count as cleared
  faultActive = false;
  setFaultLeds(false);
  scheduleNext(now);
}

void startCountdown(unsigned long now) {
  state = COUNTDOWN;
  stateStart = now;
  lastStep = -1;
  randomSeed(micros());                     // human timing makes this unpredictable
  strikes = 0;
  cleared = 0;
  issued = 0;
  faultActive = false;
  drift = 0;
  redSince = 0;
  strikeFlashUntil = 0;
  setFaultLeds(false);
  Serial.println(F("COUNTDOWN"));
}

void beginRound(unsigned long now) {
  state = RUNNING;
  stateStart = now;
  gameStart = now;
  lastDriftAt = now;
  setFaultLeds(false);
  scheduleNext(now);
  Serial.println(F("START"));
}

// ---------------------------------------------------------------- state handlers
void runIdle(unsigned long now) {
  showPressure(now);                        // lets teams test the pot before starting
  uint8_t lit = (now / 300) % 3;
  for (uint8_t i = 0; i < 3; i++) digitalWrite(PIN_FAULT[i], i == lit ? HIGH : LOW);
  if (edge[2]) startCountdown(now);         // RESET starts a round
}

void runCountdown(unsigned long now) {
  long step = (now - stateStart) / 1000;    // 0, 1, 2, then go
  if (step != lastStep) {
    lastStep = step;
    if (step < 3) {
      tone(PIN_BUZZER, 660, 150);
    } else {
      tone(PIN_BUZZER, 1320, 500);
      beginRound(now);
      return;
    }
  }
  for (uint8_t i = 0; i < 3; i++) digitalWrite(PIN_FAULT[i], i <= step ? HIGH : LOW);
  showPressure(now);
}

void runRunning(unsigned long now) {
  if (now - gameStart >= GAME_MS) {
    endGame(TIMEOUT, now);
    return;
  }

  showPressure(now);

  // Pressure watchdog: red for too long costs a strike.
  if (zone() == 2) {
    if (redSince == 0) redSince = now;
    if (now - redSince >= CRITICAL_MS) {
      redSince = now;
      if (strike(now, F("PRESSURE CRITICAL"))) return;
    }
    if (now - lastRedBeep >= 500) {
      lastRedBeep = now;
      tone(PIN_BUZZER, 1000, 120);
    }
  } else {
    redSince = 0;
  }

  // Faults.
  if (cleared < FAULTS_TO_CLEAR) {
    if (!faultActive) {
      if (now >= nextFaultAt) startFault(now);
    } else {
      digitalWrite(PIN_FAULT[activeFault], ((now / 100) % 2) == 0 ? HIGH : LOW);

      for (uint8_t i = 0; i < 3; i++) {
        if (!edge[i]) continue;
        if (i == FAULT_TO_ACTION[activeFault]) {
          clearFault(now);
          break;
        }
        if (strike(now, F("WRONG ACTION"))) return;
      }

      if (faultActive && now >= faultDeadline) {
        if (strike(now, F("MISSED FAULT"))) return;
        dropFault(now);
      }
    }
  }

  // Win: all five cleared and the core back in the green.
  if (cleared >= FAULTS_TO_CLEAR && zone() == 0) endGame(WIN, now);
}

void runEnd(unsigned long now) {
  unsigned long t = now - stateStart;
  long slot = (long)(t / 150);
  bool newSlot = slot != lastToneSlot;
  lastToneSlot = slot;

  if (state == WIN) {
    setPressureLeds(true, false, false);
    uint8_t lit = (now / 120) % 3;
    for (uint8_t i = 0; i < 3; i++) digitalWrite(PIN_FAULT[i], i == lit ? HIGH : LOW);
    if (newSlot && slot < 6) {
      static const uint16_t jingle[6] = {523, 523, 659, 659, 784, 1047};
      tone(PIN_BUZZER, jingle[slot], 140);
    }
  } else if (state == MELTDOWN) {
    bool flash = ((now / 80) % 2) == 0;
    setPressureLeds(false, false, flash);
    setFaultLeds(!flash);
    if (newSlot && slot < 27) {             // falling siren for about 4 seconds
      int f = 1600 - (int)slot * 50;
      tone(PIN_BUZZER, f < 250 ? 250 : f, 140);
    }
  } else {                                  // TIMEOUT
    bool a = ((now / 400) % 2) == 0;
    setPressureLeds(false, a, !a);
    if (newSlot && slot < 8 && (slot % 2) == 0) tone(PIN_BUZZER, 300, 200);
  }

  // After a 2 second lockout, RESET returns to standby. Press RESET again to start.
  if (t > 2000 && edge[2]) {
    state = IDLE;
    setFaultLeds(false);
    setPressureLeds(false, false, false);
    noTone(PIN_BUZZER);
    Serial.println(F("STANDBY"));
  }
}

// ---------------------------------------------------------------- arduino
void setup() {
  for (uint8_t i = 0; i < 3; i++) {
    pinMode(PIN_BTN[i], INPUT_PULLUP);
    pinMode(PIN_FAULT[i], OUTPUT);
  }
  pinMode(PIN_P_GREEN, OUTPUT);
  pinMode(PIN_P_AMBER, OUTPUT);
  pinMode(PIN_P_RED, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  Serial.begin(9600);
  Serial.println(F("REACTOR ROOM ready. Press RESET to start."));
}

void loop() {
  unsigned long now = millis();
  updateButtons(now);
  updatePressure(now);

  switch (state) {
    case IDLE:      runIdle(now);      break;
    case COUNTDOWN: runCountdown(now); break;
    case RUNNING:   runRunning(now);   break;
    default:        runEnd(now);       break;
  }
}
