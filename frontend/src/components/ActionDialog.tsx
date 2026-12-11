import type { ReactNode } from "react";
import { Modal, ScrollView, View } from "react-native";
import { Body, Button, Label } from "./ui";
import { theme } from "../config/theme";

/** Shared modal keeps confirmation controls accessible on small screens. */
export function ActionDialog({
  visible,
  title,
  message,
  confirm,
  busy = false,
  onConfirm,
  onCancel,
  children,
}: {
  visible: boolean;
  title: string;
  message?: string;
  confirm: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={() => {
        if (!busy) onCancel();
      }}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(0,0,0,0.28)",
          justifyContent: "center",
          alignItems: "center",
          padding: 24,
        }}
      >
        <View
          accessibilityViewIsModal
          style={{
            width: "100%",
            maxWidth: 420,
            maxHeight: "85%",
            backgroundColor: theme.paper,
            borderRadius: 18,
            padding: 20,
          }}
        >
          <ScrollView
            contentContainerStyle={{ gap: 16 }}
            keyboardShouldPersistTaps="handled"
          >
            <Label>{title}</Label>
            {!!message && <Body>{message}</Body>}
            {children}
            <Button title={confirm} busy={busy} onPress={onConfirm} />
            <Button title="Cancel" secondary disabled={busy} onPress={onCancel} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
