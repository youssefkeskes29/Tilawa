import React, { useMemo, useRef } from 'react';
import { PanResponder, View } from 'react-native';

/**
 * Transparent layer over the plot area that reports the pointer position (px from its left edge).
 * Kept free of children so locationX / offsetX are relative to it on every platform.
 */
export function PlotOverlay({
  left,
  top,
  width,
  height,
  onHover,
  onDragStart,
  onDragMove,
  onDragEnd,
  accessibilityLabel,
}: {
  left: number;
  top: number;
  width: number;
  height: number;
  onHover?: (x: number | null, y?: number) => void;
  onDragStart?: (x: number, y: number) => void;
  onDragMove?: (x: number, y: number) => void;
  onDragEnd?: (x: number, y: number) => void;
  accessibilityLabel?: string;
}) {
  const cb = useRef({ onHover, onDragStart, onDragMove, onDragEnd, width, height });
  cb.current = { onHover, onDragStart, onDragMove, onDragEnd, width, height };
  const startRef = useRef({ x: 0, y: 0 });

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 4,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const { width: w, height: h } = cb.current;
          const x = clamp(e.nativeEvent.locationX, 0, w);
          const y = clamp(e.nativeEvent.locationY, 0, h);
          startRef.current = { x, y };
          cb.current.onDragStart?.(x, y);
          cb.current.onHover?.(x, y);
        },
        onPanResponderMove: (_e, g) => {
          const { width: w, height: h } = cb.current;
          const x = clamp(startRef.current.x + g.dx, 0, w);
          const y = clamp(startRef.current.y + g.dy, 0, h);
          cb.current.onDragMove?.(x, y);
          cb.current.onHover?.(x, y);
        },
        onPanResponderRelease: (_e, g) => {
          const { width: w, height: h } = cb.current;
          cb.current.onDragEnd?.(clamp(startRef.current.x + g.dx, 0, w), clamp(startRef.current.y + g.dy, 0, h));
        },
        onPanResponderTerminate: (_e, g) => {
          const { width: w, height: h } = cb.current;
          cb.current.onDragEnd?.(clamp(startRef.current.x + g.dx, 0, w), clamp(startRef.current.y + g.dy, 0, h));
        },
      }),
    [],
  );

  return (
    <View
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      {...responder.panHandlers}
      onPointerMove={(e) => {
        const ne = e.nativeEvent as unknown as { offsetX?: number; offsetY?: number; pointerType?: string };
        if (ne.pointerType === 'mouse' && ne.offsetX != null) cb.current.onHover?.(clamp(ne.offsetX, 0, width), ne.offsetY);
      }}
      onPointerLeave={() => cb.current.onHover?.(null)}
      style={{ position: 'absolute', left, top, width, height, cursor: 'crosshair' } as object}
    />
  );
}

export function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}
