import { useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { Pressable } from "./LocalizedNative";
import { Text } from "./AppText";
import { Button, Label } from "./ui";
import type { Batch } from "../services/batches";
import { theme } from "../config/theme";

/** Select only a server-created batch; empty selection means all or unassigned. */
export function BatchSelect({
  batches,
  value,
  onChange,
  disabled = false,
  filter = false,
}: {
  batches: Batch[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  filter?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = batches.find((b) => b.id === value);
  const empty = filter ? "All batches" : "Unassigned";
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={filter ? "Filter by batch" : "Assign batch"}
        accessibilityState={{ expanded: open, disabled }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          borderWidth: 1,
          borderColor: theme.line,
          borderRadius: 12,
          backgroundColor: theme.paper,
          padding: 12,
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <Text style={{ flex: 1, color: theme.muted }} translate={!selected}>
          {selected?.name || empty}
        </Text>
        <Text translate={false} style={{ color: theme.muted }}>
          ⌄
        </Text>
      </Pressable>
      <Modal
        visible={open && !disabled}
        transparent
        animationType="none"
        onRequestClose={() => setOpen(false)}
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
              maxHeight: "75%",
              padding: 18,
              gap: 12,
              borderRadius: 18,
              backgroundColor: theme.paper,
            }}
          >
            <Label>{filter ? "Filter by batch" : "Assign batch"}</Label>
            <ScrollView keyboardShouldPersistTaps="handled">
              {[{ id: "", name: empty }, ...batches].map((batch) => (
                <Pressable
                  key={batch.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: value === batch.id }}
                  onPress={() => {
                    setOpen(false);
                    onChange(batch.id);
                  }}
                  style={{
                    padding: 14,
                    minHeight: 48,
                    borderRadius: 8,
                    backgroundColor: value === batch.id ? theme.cream : theme.paper,
                  }}
                >
                  <Text translate={!batch.id} style={{ color: theme.ink }}>
                    {batch.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <Button title="Cancel" secondary onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </>
  );
}
