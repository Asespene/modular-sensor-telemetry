#include <Arduino.h>

#define ANALOG_PIN A0
#define RAIN_DO_PIN 10
#define RAIN_POWER_PIN 9
#define MOTION_PIN 8

extern "C" {
  #include "proximity.h"
}


//schema table i need to initialie
/* 
schema_version
device_id
sequence
uptime_ms
sensor_id
sensor_type
metric
value
*/


// Shared sensor acquisition result.
// is_valid indicates the adapter's checks passed (not guaranteed physical connection).
// When is_valid is false, value is only an initialized placeholder and must not be serialized as a measurement.
typedef struct {
  int value;
  bool is_valid;
} SensorReading;

//schema table example
typedef struct {
  int schema_version;
  const char* device_id;
  unsigned long uptime_ms;
  const char* sensor_id;
  const char* sensor_type;
  const char* metric;
  int value;
  const char* unit;
  const char* quality;
  unsigned long sequence;
} TelemetryRecord;

bool transformToJson(const TelemetryRecord* record, char* buffer, size_t bufferSize);
void emitReading(TelemetryRecord* record, SensorReading reading);

SensorReading readPotentiometer(uint8_t pin);
SensorReading readRainSensor(uint8_t doPin, uint8_t powerPin);
SensorReading readMotionSensor(uint8_t pin);

SensorReading unavailableTest();

//instantiate a current record struct as a hard coded test
static TelemetryRecord currentRecord;
static TelemetryRecord rainRecord;
static TelemetryRecord motionRecord;

void setup() {
  Serial.begin(9600);

  pinMode(RAIN_DO_PIN, INPUT);
  pinMode(RAIN_POWER_PIN, OUTPUT);
  pinMode(MOTION_PIN, INPUT);

  delay(1500);
  
  //hardcode test data for hardware:
  currentRecord.schema_version = 1;
  currentRecord.device_id = "node-01";
  currentRecord.sensor_id = "pot-01";
  currentRecord.sensor_type = "potentiometer";
  currentRecord.metric = "raw_adc";
  currentRecord.unit = "count";
  currentRecord.sequence = 0;

  rainRecord.schema_version = 1;
  rainRecord.device_id = "node-01";
  rainRecord.sensor_id = "rain-01";
  rainRecord.sensor_type = "rain";
  rainRecord.metric = "rain_detected";
  rainRecord.unit = "state";
  rainRecord.sequence = 0;

  motionRecord.schema_version = 1;
  motionRecord.device_id = "node-01";
  motionRecord.sensor_id = "motion-01";
  motionRecord.sensor_type = "motion";
  motionRecord.metric = "motion_detected";
  motionRecord.unit = "state";
  motionRecord.sequence = 0;
}

void loop() {
  //emitReading(&currentRecord, readPotentiometer(ANALOG_PIN));
  //emitReading(&rainRecord, readRainSensor(RAIN_DO_PIN, RAIN_POWER_PIN));
  emitReading(&motionRecord, readMotionSensor(MOTION_PIN));

  delay(1000);
}

void emitReading(TelemetryRecord* record, SensorReading reading) {
  record->value = reading.value;
  record->uptime_ms = millis();
  record->quality = reading.is_valid ? "ok" : "unavailable";

  char jsonBuffer[256];
  if (transformToJson(record, jsonBuffer, sizeof(jsonBuffer))) {
    Serial.println(jsonBuffer);
    record->sequence++;
  }
}


SensorReading readPotentiometer(uint8_t pin) {
  int rawValue = analogRead(pin);
  //valid case and invalid case
  if (rawValue >= 0 && rawValue <= 1023) {
    return {rawValue, true};
  } else {
    return {0, false};
  }
}


SensorReading readRainSensor(uint8_t doPin, uint8_t powerPin) {
  //powers the sensor board during the reading, activate it so the board can read data
  digitalWrite(powerPin, HIGH);
  //let the board stabilize first
  delay(10);

  int doPinState = digitalRead(doPin);


  digitalWrite(powerPin, LOW);

  //if the reading is LOW -> RAIN
  //if the reading is HIGH -> DRY since the pad is dry so return {0, true}
  //the second paramater just means if the data is valid
  if (doPinState == LOW) {
    return {1, true};
  }
  else if (doPinState == HIGH) {
    return {0, true};
  } else {
    return {0, false};
  }
 
}

//test the unavailable case
SensorReading unavailableTest() {
  return {0, false};
}

SensorReading readMotionSensor(uint8_t pin) {
  uint8_t pinState = digitalRead(pin);

  if (pinState == HIGH) {
    return {1, true};
  }
  else if (pinState == LOW) {
    return {0, true};
  }
  else {
    return {0, false};
  }
}



bool transformToJson(const TelemetryRecord* record, char* buffer, size_t bufferSize) {
  if (record == NULL || buffer == NULL || bufferSize == 0) {
    return false;
  }

  if (!record->quality) {
    return false;
  }


  int writeStatus = 0;

  //check quality to determine if the value is "ok" or "null"
  //if both string is identical then return 0
  if (strcmp(record->quality, "ok") == 0) {
    writeStatus = snprintf(buffer, bufferSize,
      "{\"schema_version\":%d,\"device_id\":\"%s\",\"sequence\":%lu,\"uptime_ms\":%lu,\"sensor_id\":\"%s\",\"sensor_type\":\"%s\",\"metric\":\"%s\",\"value\":%d,\"unit\":\"%s\",\"quality\":\"%s\"}",
      record->schema_version,
      record->device_id,
      record->sequence,
      record->uptime_ms,
      record->sensor_id,
      record->sensor_type,
      record->metric,
      record->value,
      record->unit,
      record->quality
    );
  } else if (strcmp(record->quality, "unavailable") == 0) 
  {
    writeStatus = snprintf(buffer, bufferSize,
      "{\"schema_version\":%d,\"device_id\":\"%s\",\"sequence\":%lu,\"uptime_ms\":%lu,\"sensor_id\":\"%s\",\"sensor_type\":\"%s\",\"metric\":\"%s\",\"value\":null,\"unit\":\"%s\",\"quality\":\"%s\"}",
      record->schema_version,
      record->device_id,
      record->sequence,
      record->uptime_ms,
      record->sensor_id,
      record->sensor_type,
      record->metric,
      record->unit,
      record->quality
    );
  } else {
    return false;
  }

  if (writeStatus < 0 || static_cast<size_t>(writeStatus) >= bufferSize) {
    return false;
  } else {
    return true;
  }
}


 