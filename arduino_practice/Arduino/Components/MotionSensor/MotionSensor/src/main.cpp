#include <Arduino.h>

constexpr uint8_t MotionSensorPin = 10;
constexpr uint8_t ledPins[] = {9, 8, 7};

void setAllLeds(uint8_t state) {
    for (uint8_t pin : ledPins) {
        digitalWrite(pin, state);
    }
}

int currentMotionState = LOW;
int prevMotionState = LOW;

unsigned long lastPrintTime = 0;
const unsigned long INTERVAL_PRINTING = 1000;
unsigned long sequence = 0;

// Emit a v1 contract JSON line for the motion sensor.
void emitTelemetry(int value, unsigned long uptimeMs) {
    char jsonBuffer[256];
    int written = snprintf(
        jsonBuffer,
        sizeof(jsonBuffer),
        "{\"schema_version\":1,\"device_id\":\"node-01\",\"sequence\":%lu,"
        "\"uptime_ms\":%lu,\"sensor_id\":\"motion-01\",\"sensor_type\":\"motion\","
        "\"metric\":\"motion_detected\",\"value\":%d,\"unit\":\"state\",\"quality\":\"ok\"}",
        sequence,
        uptimeMs,
        value
    );
    if (written > 0 && static_cast<size_t>(written) < sizeof(jsonBuffer)) {
        Serial.println(jsonBuffer);
        sequence++;
    }
}

void setup() {
    Serial.begin(9600);
    pinMode(MotionSensorPin, INPUT);

    for (uint8_t pin : ledPins) {
        pinMode(pin, OUTPUT);
    }
    delay(1500);
}

void loop() {
    unsigned long now = millis();
    currentMotionState = digitalRead(MotionSensorPin);

    bool stateChanged = (currentMotionState != prevMotionState);
    if (stateChanged || (now - lastPrintTime >= INTERVAL_PRINTING)) {
        lastPrintTime = now;
        setAllLeds(currentMotionState);
        emitTelemetry(currentMotionState == HIGH ? 1 : 0, now);
    }

    prevMotionState = currentMotionState;
}
