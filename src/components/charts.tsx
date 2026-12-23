import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';

import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

import { Row, Text } from './ui';

export interface Datum {
  key: string;
  label: string;
  value: number; // cêntimos
  color?: string;
}

function useWidth(initial = 320) {
  const [w, setW] = useState(initial);
  return [w, (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)] as const;
}

/** Barras verticais (ex.: evolução mensal). */
export function BarChart({ data, height = 180, highlightKey }: { data: Datum[]; height?: number; highlightKey?: string }) {
  const { colors } = useTheme();
  const { formatMoney, formatMoneyShort } = useI18n();
  const [width, onLayout] = useWidth();
  const [sel, setSel] = useState<string | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const padTop = 22;
  const padBottom = 22;
  const chartH = height - padTop - padBottom;
  const slot = width / Math.max(1, data.length);
  const barW = Math.min(28, slot * 0.6);
  const active = data.find((d) => d.key === sel) ?? data.find((d) => d.key === highlightKey);
  return (
    <View onLayout={onLayout}>
      <Text variant="caption" muted style={{ marginBottom: 4 }}>
        {active ? `${active.label}: ${formatMoney(active.value)}` : ' '}
      </Text>
      <Svg width={width} height={height}>
        <Line x1={0} x2={width} y1={padTop + chartH} y2={padTop + chartH} stroke={colors.border} strokeWidth={1} />
        {data.map((d, i) => {
          const h = (d.value / max) * chartH;
          const x = i * slot + (slot - barW) / 2;
          const isActive = active?.key === d.key;
          return (
            <G key={d.key} onPress={() => setSel(d.key === sel ? null : d.key)}>
              <Rect x={i * slot} y={0} width={slot} height={height} fill="transparent" />
              <Rect
                x={x}
                y={padTop + chartH - Math.max(h, d.value > 0 ? 2 : 0)}
                width={barW}
                height={Math.max(h, d.value > 0 ? 2 : 0)}
                rx={6}
                fill={d.color ?? (isActive ? colors.primary : colors.primary + '88')}
              />
              <SvgText x={i * slot + slot / 2} y={height - 6} fontSize={11} fill={colors.muted} textAnchor="middle">
                {d.label.length > 4 ? d.label.slice(0, 3) : d.label}
              </SvgText>
            </G>
          );
        })}
        <SvgText x={2} y={12} fontSize={10} fill={colors.faint}>
          {formatMoneyShort(max)}
        </SvgText>
      </Svg>
    </View>
  );
}

/** Donut (ex.: despesas por categoria) com legenda. */
export function DonutChart({ data, size = 170 }: { data: Datum[]; size?: number }) {
  const { colors } = useTheme();
  const { t, formatMoney } = useI18n();
  const total = data.reduce((s, d) => s + d.value, 0);
  const stroke = 22;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
            <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.cardAlt} strokeWidth={stroke} fill="none" />
            {total > 0 &&
              data.map((d) => {
                const len = (d.value / total) * circ;
                const el = (
                  <Circle
                    key={d.key}
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    stroke={d.color ?? colors.primary}
                    strokeWidth={stroke}
                    fill="none"
                    strokeDasharray={`${Math.max(len - 1.5, 0.1)} ${circ}`}
                    strokeDashoffset={-offset}
                  />
                );
                offset += len;
                return el;
              })}
          </G>
        </Svg>
        <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Text variant="caption" muted>
            {t('common.total')}
          </Text>
          <Text variant="h3">{formatMoney(total)}</Text>
        </View>
      </View>
    </View>
  );
}

/** Barras horizontais com percentagem (ex.: por participante, por conta, por categoria). */
export function HBarList({ data, showPercent = true }: { data: Datum[]; showPercent?: boolean }) {
  const { colors } = useTheme();
  const { formatMoney } = useI18n();
  const total = data.reduce((s, d) => s + d.value, 0);
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={{ gap: 12 }}>
      {data.map((d) => (
        <View key={d.key}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 5 }}>
            <Row gap={8} style={{ flex: 1 }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: d.color ?? colors.primary }} />
              <Text numberOfLines={1} style={{ flex: 1 }}>
                {d.label}
              </Text>
            </Row>
            <Text style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>
              {formatMoney(d.value)}
              {showPercent && total > 0 ? <Text muted variant="caption">{`  ${Math.round((d.value / total) * 100)}%`}</Text> : null}
            </Text>
          </Row>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.cardAlt, overflow: 'hidden' }}>
            <View style={{ width: `${(d.value / max) * 100}%`, height: 8, borderRadius: 4, backgroundColor: d.color ?? colors.primary }} />
          </View>
        </View>
      ))}
    </View>
  );
}
