// LEGO Wireless Protocol 3.0 constants needed for the BOOST Move Hub.
// Source: https://lego.github.io/lego-ble-wireless-protocol-docs/ (MIT)

export const LWP3_SERVICE = '00001623-1212-efde-1623-785feabcd123'
export const LWP3_CHARACTERISTIC = '00001624-1212-efde-1623-785feabcd123'

export const MessageType = {
  HubProperties: 0x01,
  HubActions: 0x02,
  HubAttachedIo: 0x04,
  GenericError: 0x05,
  PortInformationRequest: 0x21,
  PortInputFormatSetupSingle: 0x41,
  PortInputFormatSetupCombined: 0x42,
  PortInformation: 0x43,
  PortValueSingle: 0x45,
  PortValueCombined: 0x46,
  PortInputFormatSingle: 0x47,
  PortInputFormatCombined: 0x48,
  PortOutputCommand: 0x81,
  PortOutputCommandFeedback: 0x82,
} as const

export const HubProperty = {
  AdvertisingName: 0x01,
  Button: 0x02,
  FirmwareVersion: 0x03,
  BatteryVoltage: 0x06,
} as const

export const HubPropertyOperation = {
  Set: 0x01,
  EnableUpdates: 0x02,
  DisableUpdates: 0x03,
  RequestUpdate: 0x05,
  Update: 0x06,
} as const

export const HubAction = {
  SwitchOff: 0x01,
  Disconnect: 0x02,
} as const

export const IoEvent = {
  Detached: 0x00,
  Attached: 0x01,
  AttachedVirtual: 0x02,
} as const

/** IO type ids relevant to set 17101. */
export const IoType = {
  Voltage: 0x14,
  Current: 0x15,
  RgbLight: 0x17,
  ColorDistanceSensor: 0x25,
  ExternalMotor: 0x26,
  InternalMotor: 0x27,
  InternalTilt: 0x28,
} as const
export type IoTypeId = (typeof IoType)[keyof typeof IoType]

/** Move Hub port ids. AB (0x10) is a virtual port the hub announces by itself. */
export const Port = {
  A: 0x00,
  B: 0x01,
  C: 0x02,
  D: 0x03,
  AB: 0x10,
  Led: 0x32,
  Tilt: 0x3a,
  Current: 0x3b,
  Voltage: 0x3c,
} as const

/** Port Information Request / Port Information: what to ask about a port. */
export const PortInfoType = {
  PortValue: 0x00,
  ModeInfo: 0x01,
  ModeCombinations: 0x02,
} as const

/** Sub-commands of Port Input Format Setup (Combined Mode). */
export const CombinedSetup = {
  SetModeAndDataSet: 0x01,
  Lock: 0x02,
  UnlockStartMultiUpdate: 0x03,
  Reset: 0x06,
} as const

export const MotorSubCommand = {
  StartPower2: 0x02,
  StartSpeed: 0x07,
  StartSpeed2: 0x08,
  StartSpeedForTime: 0x09,
  StartSpeedForTime2: 0x0a,
  StartSpeedForDegrees: 0x0b,
  StartSpeedForDegrees2: 0x0c,
  GotoAbsolutePosition: 0x0d,
  WriteDirectModeData: 0x51,
} as const

/** Startup and completion byte: execute immediately (0x10) + command feedback (0x01). */
export const STARTUP_IMMEDIATE_FEEDBACK = 0x11

export const EndState = {
  Float: 0,
  Hold: 126,
  Brake: 127,
} as const
export type EndStateId = (typeof EndState)[keyof typeof EndState]

/**
 * Power values that stop a motor. They work in StartPower only: in StartSpeed, 0 holds the
 * position and 127 is not a brake but an out-of-range speed.
 */
export const POWER_FLOAT = 0
export const POWER_BRAKE = 127

/** Port Output Command Feedback bits. */
export const Feedback = {
  BufferEmptyInProgress: 0x01,
  Completed: 0x02,
  Discarded: 0x04,
  Idle: 0x08,
  BusyFull: 0x10,
} as const

export const Mode = {
  /** Motor power (StartPower is a direct write to this mode). */
  MotorPower: 0x00,
  MotorPosition: 0x02,
  /** Move Hub internal tilt: two int8 angles. */
  TiltAngle: 0x00,
  /**
   * Move Hub internal tilt: a 32-bit count of taps (impacts) the hub has felt. Mode number as
   * listed by pylgbst's tilt sensor (MIT); the sensitivity lives in mode 6 (threshold, hold-off).
   */
  TiltOrientation: 0x02,
  TiltImpactCount: 0x03,
  TiltAcceleration: 0x04,
  TiltOrientationConfig: 0x05,
  TiltImpactConfig: 0x06,
  ColorDistanceColor: 0x00,
  ColorDistanceDistance: 0x01,
  /** "SPEC 1": colour, proximity steps, LED, partial proximity in one 4-byte value. */
  ColorDistanceCombined: 0x08,
  LedColor: 0x00,
} as const

/** LWP3 colour indexes, used by the hub LED and the colour sensor. */
export const Color = {
  Black: 0,
  Pink: 1,
  Purple: 2,
  Blue: 3,
  LightBlue: 4,
  Cyan: 5,
  Green: 6,
  Yellow: 7,
  Orange: 8,
  Red: 9,
  White: 10,
  None: 255,
} as const
export type ColorId = (typeof Color)[keyof typeof Color]

/** What the tilt sensor's orientation mode reports. */
export const Orientation = {
  Normal: 0,
  Forward: 1,
  Backward: 2,
  Left: 3,
  Right: 4,
  UpsideDown: 5,
} as const

/**
 * The colour a reading of the colour sensor means. The sensor reports a green brick as 5, which
 * the hub's light shows as cyan (seen on a real hub).
 */
export const sensorColor = (index: number): number => (index === Color.Cyan ? Color.Green : index)

/** The colours the sensor can tell apart. */
export const SENSOR_COLORS: readonly number[] = [
  Color.Red,
  Color.Yellow,
  Color.Green,
  Color.Blue,
  Color.White,
  Color.Black,
]

export const ErrorCode = {
  Ack: 0x01,
  Mack: 0x02,
  BufferOverflow: 0x03,
  Timeout: 0x04,
  CommandNotRecognized: 0x05,
  InvalidUse: 0x06,
  Overcurrent: 0x07,
  InternalError: 0x08,
} as const
