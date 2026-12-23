import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tr } from '@/i18n';
import { initials } from '@/lib/format';
import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export const MAX_WIDTH = 720;

// ---------- Texto ----------
type TextVariant = 'title' | 'h2' | 'h3' | 'body' | 'label' | 'caption' | 'big';
export function Text({
  children,
  variant = 'body',
  muted,
  color,
  style,
  numberOfLines,
  center,
}: {
  children: ReactNode;
  variant?: TextVariant;
  muted?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  center?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <RNText
      numberOfLines={numberOfLines}
      style={[
        textStyles[variant],
        { color: color ?? (muted ? colors.muted : colors.text) },
        center && { textAlign: 'center' },
        style,
      ]}>
      {children}
    </RNText>
  );
}
const textStyles = StyleSheet.create({
  big: { fontSize: 34, fontWeight: '700', letterSpacing: -0.5 },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: -0.3 },
  h2: { fontSize: 19, fontWeight: '700' },
  h3: { fontSize: 16, fontWeight: '600' },
  body: { fontSize: 15 },
  label: { fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  caption: { fontSize: 13 },
});

// ---------- Ecrã ----------
export function Screen({
  children,
  title,
  scroll = true,
  headerRight,
  padded = true,
  bottomInset = true,
}: {
  children: ReactNode;
  title?: string;
  scroll?: boolean;
  headerRight?: () => ReactNode;
  padded?: boolean;
  bottomInset?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const inner = (
    <View style={[styles.inner, padded && styles.padded, bottomInset && { paddingBottom: 24 + insets.bottom }]}>{children}</View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {title !== undefined && <Stack.Screen options={headerRight ? { title, headerRight } : { title }} />}
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
    </View>
  );
}

// ---------- Cartão ----------
export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const { colors } = useTheme();
  const base = [styles.card, { backgroundColor: colors.card, borderColor: colors.border }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export function Row({ children, style, gap = 12 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Spacer({ h = 16 }: { h?: number }) {
  return <View style={{ height: h }} />;
}

export function Divider() {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 4 }} />;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: { label: string; onPress: () => void } }) {
  const { colors } = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: 20, marginBottom: 10 }}>
      <Text variant="label" muted>
        {children}
      </Text>
      {action && (
        <Pressable onPress={action.onPress} hitSlop={10}>
          <Text variant="caption" color={colors.primary} style={{ fontWeight: '600' }}>
            {action.label}
          </Text>
        </Pressable>
      )}
    </Row>
  );
}

// ---------- Botões ----------
export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
  small,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const { colors } = useTheme();
  const bg = { primary: colors.primary, secondary: colors.primarySoft, ghost: 'transparent', danger: colors.negativeSoft }[variant];
  const fg = { primary: colors.onPrimary, secondary: colors.primary, ghost: colors.primary, danger: colors.danger }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Row gap={8}>
          {icon && <Ionicons name={icon} size={small ? 16 : 18} color={fg} />}
          <RNText style={{ color: fg, fontSize: small ? 14 : 16, fontWeight: '600' }}>{title}</RNText>
        </Row>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, color, size = 22, label }: { icon: IconName; onPress: () => void; color?: string; size?: number; label?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityLabel={label} onPress={onPress} hitSlop={10} style={({ pressed }) => [{ padding: 6, opacity: pressed ? 0.6 : 1 }]}>
      <Ionicons name={icon} size={size} color={color ?? colors.primary} />
    </Pressable>
  );
}

// ---------- Campos ----------
export function Field({ label, error, style, ...props }: TextInputProps & { label?: string; error?: string | null }) {
  const { colors } = useTheme();
  return (
    <View style={{ marginBottom: 14 }}>
      {label && (
        <Text variant="caption" muted style={{ marginBottom: 6, fontWeight: '600' }}>
          {label}
        </Text>
      )}
      <TextInput
        placeholderTextColor={colors.faint}
        {...props}
        style={[
          styles.input,
          { backgroundColor: colors.card, borderColor: error ? colors.danger : colors.border, color: colors.text },
          props.multiline && { minHeight: 80, textAlignVertical: 'top', paddingTop: 12 },
          style,
        ]}
      />
      {error ? (
        <Text variant="caption" color={colors.danger} style={{ marginTop: 4 }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
  color,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  color?: string;
}) {
  const { colors } = useTheme();
  const accent = color ?? colors.primary;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? accent : colors.card,
          borderColor: selected ? accent : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      {icon && <Ionicons name={icon} size={15} color={selected ? '#fff' : accent} />}
      <RNText style={{ color: selected ? '#fff' : colors.text, fontSize: 14, fontWeight: selected ? '600' : '500' }}>{label}</RNText>
    </Pressable>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: colors.cardAlt }]}>
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[styles.segment, sel && { backgroundColor: colors.card, shadowOpacity: 0.08 }]}>
            <RNText style={{ color: sel ? colors.text : colors.muted, fontWeight: sel ? '600' : '500', fontSize: 14 }}>{o.label}</RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- Visual ----------
export function IconCircle({ icon, color, size = 42 }: { icon: string; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2.6, backgroundColor: color + '22', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon as IconName} size={size * 0.5} color={color} />
    </View>
  );
}

const AVATAR_COLORS = ['#5B7BD5', '#4FA387', '#D08A4E', '#B06AB3', '#C85C6C', '#4A9FBF', '#8E8A3E', '#7A6BC9'];
export function Avatar({ name, size = 36, seed }: { name: string; size?: number; seed?: string }) {
  const key = seed ?? name;
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  const c = AVATAR_COLORS[h % AVATAR_COLORS.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}>
      <RNText style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.38 }}>{initials(name)}</RNText>
    </View>
  );
}

export function Money({ cents, variant = 'h3', signed, colored, style }: { cents: number; variant?: TextVariant; signed?: boolean; colored?: boolean; style?: StyleProp<TextStyle> }) {
  const { colors } = useTheme();
  const { formatMoney } = useI18n();
  const color = colored ? (cents > 0 ? colors.positive : cents < 0 ? colors.negative : colors.muted) : undefined;
  return (
    <Text variant={variant} color={color} style={[{ fontVariant: ['tabular-nums'] }, style]}>
      {formatMoney(cents, { sign: signed })}
    </Text>
  );
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'positive' | 'negative' | 'primary' }) {
  const { colors } = useTheme();
  const map = {
    neutral: [colors.cardAlt, colors.muted],
    positive: [colors.positiveSoft, colors.positive],
    negative: [colors.negativeSoft, colors.negative],
    primary: [colors.primarySoft, colors.primary],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
      <RNText style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{label}</RNText>
    </View>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 20, gap: 10 }}>
      <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={30} color={colors.primary} />
      </View>
      <Text variant="h3" center>
        {title}
      </Text>
      {text && (
        <Text muted center>
          {text}
        </Text>
      )}
      {action}
    </View>
  );
}

export function Loading() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, backgroundColor: colors.bg }}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

export function ListItem({
  left,
  title,
  subtitle,
  right,
  onPress,
}: {
  left?: ReactNode;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
}) {
  const content = (
    <Row style={{ paddingVertical: 10 }}>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="h3" numberOfLines={1} style={{ fontWeight: '500' }}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" muted numberOfLines={1} style={{ marginTop: 2 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </Row>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ opacity: pressed ? 0.6 : 1 }]}>
      {content}
    </Pressable>
  );
}

// ---------- Diálogos que funcionam em telemóvel e na Web ----------
export function confirmAsync(title: string, message: string, confirmLabel: string, destructive = false): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: tr('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]),
  );
}

export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') window.alert(message ? `${title}\n\n${message}` : title);
  else Alert.alert(title, message);
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', flexGrow: 1 },
  padded: { paddingHorizontal: 16, paddingTop: 12 },
  card: { borderRadius: 18, padding: 16, borderWidth: StyleSheet.hairlineWidth },
  button: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  buttonSmall: { height: 38, borderRadius: 11, paddingHorizontal: 14 },
  input: { height: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  segmented: { flexDirection: 'row', borderRadius: 12, padding: 3 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10, shadowColor: '#000', shadowOpacity: 0, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
});
