// Receipt confirmation, not proof of physical probe contact or calibration.
// Require 3 consecutive eligible readings before capturing the assessment moisture result.
export const MOISTURE_CAPTURE = { consecutiveReadings: 3 } as const;
