import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { space, type Piece } from "@/lib/theme";

const ARM = 34; // How far each piece reaches around the other
const GAP = 6;
const CURVE = 18;
const DROP = 18; // Each piece ends this far short of the other, as in the symbol

interface Half extends Piece {
  children: ReactNode;
  onPress: () => void;
  label: string;
}

/**
 * The GreekDash symbol, stretched into a layout: two L-shaped pieces that lock
 * together. The top one reaches down the right side, the bottom one up the left.
 */
export function Interlock({ top, bottom }: { top: Half; bottom: Half }) {
  const [width, setWidth] = useState(0);
  const [topHeight, setTopHeight] = useState(0);
  const [bottomHeight, setBottomHeight] = useState(0);
  const seam = topHeight; // Where the top piece ends and the bottom one begins
  const height = seam + GAP + bottomHeight;
  const left = ARM + GAP;
  const right = width - ARM - GAP;

  const topPath = `M${left} 0H${width}V${height - DROP}H${width - ARM}V${seam}H${left + CURVE}A${CURVE} ${CURVE} 0 0 1 ${left} ${seam - CURVE}Z`;
  const bottomPath = `M0 ${DROP}H${ARM}V${seam - CURVE}A${CURVE + GAP} ${CURVE + GAP} 0 0 0 ${left + CURVE} ${seam + GAP}H${right}V${height}H0Z`;

  return (
    <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {width > 0 && topHeight > 0 && bottomHeight > 0 && (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill} accessible={false}>
          <Path d={bottomPath} fill={bottom.fill} />
          <Path d={topPath} fill={top.fill} />
        </Svg>
      )}
      <Pressable
        onLayout={({ nativeEvent }) => setTopHeight(nativeEvent.layout.height)}
        onPress={top.onPress}
        accessibilityRole="button"
        accessibilityLabel={top.label}
        style={({ pressed }) => ({
          marginLeft: left,
          padding: space.l,
          paddingLeft: space.l + 2,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        {top.children}
      </Pressable>
      <Pressable
        onLayout={({ nativeEvent }) => setBottomHeight(nativeEvent.layout.height)}
        onPress={bottom.onPress}
        accessibilityRole="button"
        accessibilityLabel={bottom.label}
        style={({ pressed }) => ({
          marginTop: GAP,
          marginRight: ARM + GAP,
          padding: space.l,
          paddingTop: space.xl,
          paddingBottom: space.l,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        {bottom.children}
      </Pressable>
    </View>
  );
}
