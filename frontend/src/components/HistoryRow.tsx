import { RecordBatchAssignment, type AssignmentProps } from "./RecordBatchAssignment";
import { useLanguage } from "../localization/LanguageContext";
import { localeFor } from "../localization/translate";
import { Pressable, Image } from "./LocalizedNative";
import { moistureLabel } from "../utils/moistureLabel";
import { useState } from "react";
import { Modal, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import type { GradingResult } from "../types/grading";
import { theme } from "../config/theme";
import { measurement } from "../utils/format";
import { recordLabel } from "../utils/historySummary";
import { Icon } from "./Icon";

/** Render one saved grading record with its navigation action. */
export function HistoryRow({
  result,
  onPress,
  compact = false,
  batchAssignment,
  onDelete,
  deleteDisabled = false,
}: {
  result: GradingResult;
  onPress: () => void;
  compact?: boolean;
  batchAssignment?: Omit<AssignmentProps, "onClose">;
  onDelete?: () => void;
  deleteDisabled?: boolean;
}) {
  const { language, t } = useLanguage();
  const [imageFailed, setImageFailed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [assigning, setAssigning] = useState(false);
  function closeMenu() {
    setMenuOpen(false);
    setAssigning(false);
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        translateLabel={false}
        accessibilityLabel={t("Open record {id}", { id: recordLabel(result.id) })}
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.65 }]}
      >
        <View style={styles.header}>
          <Text translate={false} style={styles.id}>
            #{recordLabel(result.id)}
          </Text>
          {!compact && (
            <Text
              style={{
                flexShrink: 1,
                textAlign: "right",
                fontSize: 10,
                fontWeight: "700",
                color:
                  result.finalStatus === "GRADE_ACCEPTED"
                    ? theme.success
                    : result.finalStatus === "MOISTURE_NON_COMPLIANT"
                      ? theme.danger
                      : theme.warning,
              }}
            >
              {result.finalStatus.replace(/_/g, " ")}
            </Text>
          )}
        </View>
        <View style={styles.content}>
          {!compact &&
            (result.imageUri && !imageFailed ? (
              <Image
                source={{ uri: result.imageUri }}
                style={styles.image}
                onError={() => setImageFailed(true)}
              />
            ) : (
              <View
                style={[
                  styles.image,
                  { alignItems: "center", justifyContent: "center" },
                ]}
              >
                <Icon name="camera" />
              </View>
            ))}
          <View style={styles.details}>
            <Text style={styles.meta}>
              {result.isMock ? "Sample data · " : ""}
              {new Date(result.timestamp).toLocaleString(localeFor(language))}
            </Text>
            <Text translate={false} numberOfLines={2} style={styles.batch}>
              {t("Batch")}: {result.batchName || result.batchId || t("Unassigned")}
            </Text>
            {!compact && (
              <Text style={styles.meta}>
                {measurement(result.diameterMm, "mm")} ·{" "}
                {moistureLabel(result.moistureStatus, result.moistureRawAdc)}
              </Text>
            )}
          </View>
          <View style={styles.actions}>
            <View style={styles.grade}>
              <Text style={styles.gradeText}>{result.finalGrade ?? "Review"}</Text>
            </View>
          </View>
          {!compact && (
            <Pressable
              accessibilityRole="button"
              translateLabel={false}
              accessibilityLabel={t("Options for record {id}", {
                id: recordLabel(result.id),
              })}
              accessibilityState={{ expanded: menuOpen }}
              onPress={(event) => {
                event.stopPropagation();
                setMenuOpen(true);
              }}
              style={({ pressed }) => [styles.menuButton, pressed && { opacity: 0.6 }]}
            >
              <View accessible={false} style={{ gap: 3 }}>
                {[0, 1, 2].map((dot) => (
                  <View key={dot} style={styles.dot} />
                ))}
              </View>
            </Pressable>
          )}
        </View>
      </Pressable>
      <Modal
        transparent
        visible={menuOpen}
        animationType="fade"
        onRequestClose={closeMenu}
      >
        <View style={styles.overlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close record options"
            style={StyleSheet.absoluteFill}
            onPress={closeMenu}
          />
          <View style={styles.menu} accessibilityViewIsModal>
            {assigning && batchAssignment ? (
              <RecordBatchAssignment {...batchAssignment} onClose={closeMenu} />
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  style={styles.menuItem}
                  onPress={() => {
                    setMenuOpen(false);
                    onPress();
                  }}
                >
                  <Text style={styles.menuText}>View info</Text>
                </Pressable>
                {batchAssignment && (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.menuItem}
                    onPress={() => setAssigning(true)}
                  >
                    <Text
                      style={[
                        styles.menuText,
                        { color: theme.primary, fontWeight: "600" },
                      ]}
                    >
                      Assign batch
                    </Text>
                  </Pressable>
                )}
                {onDelete && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: deleteDisabled }}
                    disabled={deleteDisabled}
                    style={[styles.menuItem, { opacity: deleteDisabled ? 0.5 : 1 }]}
                    onPress={() => {
                      setMenuOpen(false);
                      onDelete();
                    }}
                  >
                    <Text style={[styles.menuText, { color: theme.dangerLight }]}>
                      Delete
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  style={styles.menuItem}
                  onPress={closeMenu}
                >
                  <Text style={[styles.menuText, { color: theme.muted }]}>Cancel</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}
const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  batch: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "600",
    color: theme.primary,
  },
  content: { flexDirection: "row", alignItems: "center", gap: 8 },
  row: {
    padding: 12,
    gap: 10,
    backgroundColor: theme.paper,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.line,
  },
  details: { flex: 1, minWidth: 0, gap: 4 },
  actions: { width: 76, flexShrink: 0, alignItems: "center", justifyContent: "center" },
  menuButton: {
    width: 44,
    minHeight: 44,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: theme.muted },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.28)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  menu: {
    width: "100%",
    maxWidth: 340,
    maxHeight: "80%",
    backgroundColor: theme.paper,
    borderRadius: 16,
    padding: 12,
  },
  menuItem: {
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  menuText: { color: theme.muted, fontSize: 14, textAlign: "center" },
  image: {
    flexShrink: 0,
    width: 43,
    height: 43,
    borderRadius: 7,
    backgroundColor: theme.cream,
  },
  id: { color: theme.ink, fontSize: 12, fontWeight: "700" },
  meta: { color: theme.muted, fontSize: 10, lineHeight: 14 },
  grade: {
    backgroundColor: theme.cream,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 7,
    maxWidth: 90,
  },
  gradeText: {
    textAlign: "center",
    fontFamily: theme.serif,
    fontSize: 14,
    color: theme.primary,
    fontWeight: "700",
  },
});
