# Sensor node: ESP32 + MPU6050

One accelerometer, one structure. The sketch samples 512 readings per axis at
200 Hz (2.56 s), removes the DC offset so gravity and mounting tilt do not count
as vibration, and posts one JSON window every 20 s.

## Wiring

| MPU6050 | ESP32 | Note |
| --- | --- | --- |
| VCC | 3V3 | 3.3 V only. 5 V destroys the board. |
| GND | GND | common ground |
| SDA | GPIO 21 | I2C data |
| SCL | GPIO 22 | I2C clock |
| AD0 | GND | sets the address to 0x68 |
| INT | — | not used |

Flash with the Arduino IDE: install the `esp32` board package, pick **ESP32 Dev
Module**, open `tremor_esp32/tremor_esp32.ino`, fill in the Wi-Fi name, password,
site URL, structure id and API key at the top, upload. The serial monitor at
115200 baud prints the response code of every window.

## Before you attach it to anything

**Get permission in writing.** A structure has an owner: the building manager,
the bridge authority, the facilities office, the pool if it is the pool building.
Ask for a name and an email, and say what you are mounting and where. Never
attach a device to a public bridge, a balcony you do not rent, or a building you
do not control.

Then:

1. **Mount it rigidly.** Epoxy or a screwed bracket onto a stiff member. Not
   tape, not a zip tie, not a loose panel. A sensor that moves measures itself.
2. **Write down where it is and which way it points.** Every number afterwards
   depends on that.
3. **Keep it dry and out of reach**, and label it with a phone number.
4. **Pick a spot where a change would matter** and where you can go back and look:
   mid-span of a footbridge, a stair landing, the beam under a rooftop unit.
5. **Leave it quiet for a baseline period.** Learning a baseline while people are
   jumping on the structure produces a baseline that means nothing.

## What it will not tell you

One accelerometer sees motion at one point. It cannot see a crack on the far side
of a beam, corrosion inside a bearing, a void under a footing, or slow static
deformation. An alert is a reason to send someone to look, never a diagnosis and
never a certification.
