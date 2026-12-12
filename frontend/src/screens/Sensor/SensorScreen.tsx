import { Pressable, ActivityIndicator } from "../../components/LocalizedNative";
import { TextInput } from "../../components/LocalizedInput";
import { CloudDevices, CloudSensorService } from "../../services/cloudSensor";
import { useDesktopLayout } from "../../hooks/useDesktopLayout";
import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { useAuth } from "../../context/AuthContext";
import { cloudRequest } from "../../services/cloudApi";
import { View } from "react-native";
import { Text } from "../../components/AppText";
import {
  Body,
  Button,
  Card,
  DemoNotice,
  Heading,
  Label,
  Page,
  StatusBadge,
  WarningMessage,
} from "../../components/ui";
import { ConfidenceRing } from "../../components/ConfidenceRing";
import { Icon } from "../../components/Icon";
import { useSensor } from "../../hooks/useSensor";
import { sensorService } from "../../services/ble";
import { errorMessage } from "../../utils/format";
import { theme } from "../../config/theme";
import { BLE } from "../../config/ble";
import { provisionalLabel } from "../../services/sensorReading";

/** Present live sensor readings, pairing and connection actions for the configured transport. */
export function SensorScreen() {
  const desktop = useDesktopLayout();
  const sensor = useSensor();
  const [error, setError] = useState("");
  const busy = sensor.state === "scanning" || sensor.state === "connecting";
  const cloud = BLE.mode === "cloud";
  const [pairCode, setPairCode] = useState("");
  const wifi = BLE.mode === "wifi" || cloud;
  const { user } = useAuth();
  const [pairingOwner, setPairingOwner] = useState<string | null>(null);
  const [pairingVersion, setPairingVersion] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const owner = user?.uid;
      setPairingOwner(null);
      if (cloud && owner)
        void Promise.all([
          cloudRequest("/devices", {}, owner),
          cloudRequest("/permissions", {}, owner),
        ])
          .then(([raw, permissions]) => {
            const devices = CloudDevices.parse(raw);
            const access = permissions as { can_generate_reports?: boolean };
            // Show pairing only for a confirmed non-admin with no paired device.
            if (
              active &&
              access?.can_generate_reports === false &&
              !devices.some((d) => !d.revoked)
            )
              setPairingOwner(owner);
          })
          .catch(() => {
            if (active) setPairingOwner(null);
          });
      return () => {
        active = false;
      };
    }, [cloud, user?.uid, pairingVersion]),
  );
  const showPairing =
    cloud &&
    pairingOwner === user?.uid &&
    !sensor.device &&
    sensor.devices.length === 0;
  const unavailable =
    !busy &&
    (!!sensor.stale ||
      !!sensor.error ||
      ["not_found", "connection_lost", "error"].includes(sensor.state) ||
      (sensor.state === "connected" && sensor.medianAdc == null && !sensor.isMock));
  const live = sensor.state === "connected" && !unavailable;

  /** Run a sensor operation and surface its error in the screen. */
  async function action(operation: () => Promise<void>) {
    setError("");
    try {
      await operation();
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  return (
    <Page>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <Heading title="Moisture Sensor" />
      </View>
      <View
        style={{
          flexDirection: desktop ? "row" : "column",
          gap: desktop ? 24 : 14,
          alignItems: "stretch",
        }}
      >
        <View style={{ flex: desktop ? 0.9 : undefined, minWidth: 0, gap: 14 }}>
          <Card
            style={{
              backgroundColor: theme.paper,
              borderWidth: 0,
              alignItems: "center",
              paddingVertical: 20,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={wifi ? "Find Wi-Fi Sensor" : "Scan for Sensor"}
              accessibilityState={{
                disabled: busy || live,
                busy,
              }}
              disabled={busy || live}
              onPress={() => void action(sensor.scan)}
              style={{
                backgroundColor: theme.blueBg,
                width: 52,
                height: 52,
                borderRadius: 26,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {busy ? (
                <ActivityIndicator color={theme.blue} />
              ) : (
                <Icon name={wifi ? "wifi" : "bluetooth"} size={28} color={theme.blue} />
              )}
            </Pressable>
            <Body>
              {sensor.state === "scanning"
                ? sensor.isMock
                  ? "Finding sample sensor…"
                  : wifi
                    ? "Checking the configured Wi-Fi sensor…"
                    : "Scanning for Moisture Sensor…"
                : sensor.state === "connecting"
                  ? sensor.isMock
                    ? "Opening sample sensor…"
                    : "Connecting to Moisture Sensor…"
                  : unavailable
                    ? "No sensor available"
                    : live
                      ? "Moisture probe connected"
                      : "Connect your moisture probe"}
            </Body>
          </Card>
          {sensor.isMock && <DemoNotice />}
          {showPairing && (
            <Card>
              <Label>Pair moisture device</Label>
              <Body>
                Connect ESP32 by USB, enter PAIR in Serial Monitor, then paste its
                temporary code here.
              </Body>
              <TextInput
                accessibilityLabel="Device pairing code"
                value={pairCode}
                onChangeText={setPairCode}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={32}
                style={{
                  borderWidth: 1,
                  borderColor: theme.line,
                  borderRadius: 10,
                  padding: 12,
                  color: theme.ink,
                }}
              />
              <Button
                title="Pair Device"
                disabled={busy || pairCode.trim().length !== 32}
                onPress={() =>
                  void action(async () => {
                    if (sensorService instanceof CloudSensorService) {
                      await sensorService.pair(pairCode);
                      setPairCode("");
                      setPairingVersion((v) => v + 1);
                    }
                  })
                }
              />
            </Card>
          )}
          {!!error && <WarningMessage text={error} error />}
          {live && sensor.device && (
            <Card>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Icon name={wifi ? "wifi" : "bluetooth"} color={theme.blue} size={20} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Label>Moisture Sensor</Label>
                  <Body>
                    {sensor.isMock
                      ? "Sample readings"
                      : wifi
                        ? "Live median ADC · Wi-Fi updates"
                        : "Live median ADC · BLE notifications"}
                  </Body>
                </View>
                <StatusBadge label="Connected" tone="blue" />
              </View>
            </Card>
          )}
          {!unavailable &&
            sensor.state !== "connected" &&
            sensor.devices.map((device) => (
              <Card key={device.id}>
                <Label>Moisture Sensor</Label>
                <Button
                  title="Connect Sensor"
                  color={theme.blue}
                  disabled={busy}
                  onPress={() => void action(() => sensor.connect(device.id))}
                />
              </Card>
            ))}
        </View>
        <View style={{ flex: desktop ? 1.1 : undefined, minWidth: 0, gap: 14 }}>
          <Card style={{ alignItems: "center", paddingVertical: desktop ? 32 : 23 }}>
            {sensor.isMock ? (
              <ConfidenceRing
                value={
                  sensor.moisturePercent === null ? null : sensor.moisturePercent / 100
                }
                label=""
                color={theme.blue}
                track="#DEEBF3"
                size={110}
              />
            ) : (
              <View
                style={{
                  width: 110,
                  height: 110,
                  borderRadius: 55,
                  borderWidth: 4,
                  borderColor: "#DEEBF3",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: theme.paper,
                }}
              >
                <Text style={{ fontSize: 25, fontWeight: "800", color: theme.blue }}>
                  {live ? (sensor.medianAdc ?? "—") : "—"}
                </Text>
                <Text style={{ fontSize: 10, color: theme.muted }}>MEDIAN ADC</Text>
              </View>
            )}
            <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "600" }}>
              {sensor.isMock ? "Sample moisture" : "Live Median ADC"}
            </Text>
            <Body>
              {unavailable
                ? "No sensor available"
                : (sensor.isMock ? sensor.moisturePercent : sensor.medianAdc) == null
                  ? "No reading received"
                  : "Latest reading from the connected sensor"}
            </Body>
            {!sensor.isMock && live && (
              <>
                <StatusBadge
                  label={
                    !live
                      ? "No sensor available"
                      : provisionalLabel(sensor.provisionalStatus, sensor.medianAdc)
                  }
                  tone={
                    !live || !sensor.provisionalStatus
                      ? "neutral"
                      : sensor.provisionalStatus === "PASS"
                        ? "success"
                        : "danger"
                  }
                />
              </>
            )}
          </Card>
          {live ? (
            <Button
              title="Disconnect Sensor"
              color={theme.blue}
              secondary
              onPress={sensor.disconnect}
            />
          ) : (
            <Button
              title="Reconnect"
              icon="refresh"
              color={theme.blue}
              secondary
              disabled={busy}
              onPress={() => void action(sensor.reconnect)}
            />
          )}
        </View>
      </View>
    </Page>
  );
}
