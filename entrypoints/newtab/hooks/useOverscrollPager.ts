import { useCallback, useEffect, useRef, useState } from 'react';

export interface OverscrollHintState {
  direction: 'prev' | 'next';
  /** 0 ~ 1 蓄力进度 */
  progress: number;
}

interface UseOverscrollPagerOptions {
  totalScreens: number;
  disabled?: boolean;
  getScrollContainer: (screenIndex: number) => HTMLElement | null;
}

const TRANSITION_LOCK_MS = 480;
const BOUNDARY_MOMENTUM_COOLDOWN_MS = 180;
const HERO_THRESHOLD = 40;
const SHORT_PAGE_THRESHOLD = 56;
const SCROLLABLE_PAGE_THRESHOLD = 95;
const ACCUMULATOR_IDLE_MS = 220;

export function useOverscrollPager({
  totalScreens,
  disabled = false,
  getScrollContainer,
}: UseOverscrollPagerOptions) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [overscrollHint, setOverscrollHint] = useState<OverscrollHintState | null>(null);
  /** 边界实时弹性阻尼位移（px），让滚轮未翻页前也有物理跟手反馈 */
  const [pullOffsetPx, setPullOffsetPx] = useState(0);

  const activeIndexRef = useRef(0);
  const transitioningRef = useRef(false);
  const lastInternalScrollAtRef = useRef(0);
  const overscrollAccumRef = useRef(0);
  const pullPxRef = useRef(0);
  const pullVelocityRef = useRef(0);
  const decayTimerRef = useRef<number | null>(null);
  const springRafRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);

  activeIndexRef.current = activeIndex;

  useEffect(() => {
    if (activeIndex >= totalScreens && totalScreens > 0) {
      setActiveIndex(totalScreens - 1);
    }
  }, [activeIndex, totalScreens]);

  const stopSpring = useCallback(() => {
    if (springRafRef.current !== null) {
      cancelAnimationFrame(springRafRef.current);
      springRafRef.current = null;
    }
    pullVelocityRef.current = 0;
  }, []);

  const springBackPull = useCallback(() => {
    stopSpring();
    const step = () => {
      // 临界阻尼 UISpring 回弹：轻盈加速收拢且无多余震荡过冲
      const force = -pullPxRef.current * 0.18;
      pullVelocityRef.current = (pullVelocityRef.current + force) * 0.58;
      pullPxRef.current += pullVelocityRef.current;

      if (Math.abs(pullPxRef.current) < 0.5 && Math.abs(pullVelocityRef.current) < 0.6) {
        pullPxRef.current = 0;
        pullVelocityRef.current = 0;
        setPullOffsetPx(0);
        setOverscrollHint(null);
        springRafRef.current = null;
        return;
      }
      setPullOffsetPx(pullPxRef.current);
      springRafRef.current = requestAnimationFrame(step);
    };
    springRafRef.current = requestAnimationFrame(step);
  }, [stopSpring]);

  const resetOverscrollImmediate = useCallback(() => {
    stopSpring();
    overscrollAccumRef.current = 0;
    pullPxRef.current = 0;
    setPullOffsetPx(0);
    setOverscrollHint(null);
    if (decayTimerRef.current) {
      window.clearTimeout(decayTimerRef.current);
      decayTimerRef.current = null;
    }
  }, [stopSpring]);

  const goToScreen = useCallback(
    (targetIndex: number) => {
      const clamped = Math.max(0, Math.min(totalScreens - 1, targetIndex));
      const prevIndex = activeIndexRef.current;
      if (clamped === prevIndex) {
        springBackPull();
        return;
      }

      resetOverscrollImmediate();
      transitioningRef.current = true;
      setIsTransitioning(true);
      setActiveIndex(clamped);

      requestAnimationFrame(() => {
        const targetContainer = getScrollContainer(clamped);
        if (targetContainer) {
          if (clamped > prevIndex) {
            targetContainer.scrollTop = 0;
          } else if (clamped < prevIndex) {
            targetContainer.scrollTop = Math.max(
              0,
              targetContainer.scrollHeight - targetContainer.clientHeight,
            );
          }
        }
      });

      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = window.setTimeout(() => {
        transitioningRef.current = false;
        setIsTransitioning(false);
      }, TRANSITION_LOCK_MS);
    },
    [getScrollContainer, resetOverscrollImmediate, springBackPull, totalScreens],
  );

  useEffect(() => {
    if (disabled) {
      resetOverscrollImmediate();
      return;
    }

    const scheduleSpringBack = () => {
      if (decayTimerRef.current) {
        window.clearTimeout(decayTimerRef.current);
      }
      decayTimerRef.current = window.setTimeout(() => {
        overscrollAccumRef.current = 0;
        springBackPull();
      }, ACCUMULATOR_IDLE_MS);
    };

    const handleWheel = (e: WheelEvent) => {
      if (disabled || e.ctrlKey || e.metaKey) return;
      if (transitioningRef.current) {
        e.preventDefault();
        return;
      }

      const rawDeltaY = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
      if (Math.abs(rawDeltaY) < 1.5) return;

      const currentIdx = activeIndexRef.current;
      const movingDown = rawDeltaY > 0;
      const movingUp = rawDeltaY < 0;

      // 第 0 屏（纯净搜索首屏）：轻拨即丝滑切入书签屏
      if (currentIdx === 0) {
        if (!movingDown || totalScreens <= 1) return;
        e.preventDefault();
        stopSpring();
        overscrollAccumRef.current += Math.min(rawDeltaY, 60);
        if (overscrollAccumRef.current >= HERO_THRESHOLD) {
          goToScreen(1);
        } else {
          const pull = -Math.tanh(overscrollAccumRef.current / 80) * 28;
          pullPxRef.current = pull;
          setPullOffsetPx(pull);
          scheduleSpringBack();
        }
        return;
      }

      const container = getScrollContainer(currentIdx);
      const hasInternalScroll = container
        ? container.scrollHeight > container.clientHeight + 4
        : false;
      const atTop = container ? container.scrollTop <= 2 : true;
      const atBottom = container
        ? container.scrollTop + container.clientHeight >= container.scrollHeight - 2
        : true;

      // 内容超出一屏且尚未触达对应边界 -> 原生 120fps 屏内滚动
      if (hasInternalScroll && ((movingDown && !atBottom) || (movingUp && !atTop))) {
        lastInternalScrollAtRef.current = performance.now();
        if (overscrollAccumRef.current !== 0 || pullPxRef.current !== 0) {
          resetOverscrollImmediate();
        }
        return;
      }

      // 已在最后一屏底部继续下滑：轻微弹性回弹阻尼，不翻页
      if (movingDown && currentIdx >= totalScreens - 1) {
        e.preventDefault();
        stopSpring();
        overscrollAccumRef.current += Math.min(rawDeltaY, 50);
        const pull = -Math.tanh(overscrollAccumRef.current / 140) * 22;
        pullPxRef.current = pull;
        setPullOffsetPx(pull);
        scheduleSpringBack();
        return;
      }

      e.preventDefault();
      stopSpring();
      const now = performance.now();

      // 刚从长列表内部滚到底部的短暂惯性缓冲期：提供轻微弹性跟手视觉反馈但暂不跳页
      if (
        hasInternalScroll &&
        now - lastInternalScrollAtRef.current < BOUNDARY_MOMENTUM_COOLDOWN_MS
      ) {
        const gentlePull = movingDown ? -10 : 10;
        pullPxRef.current = gentlePull;
        setPullOffsetPx(gentlePull);
        setOverscrollHint({
          direction: movingDown ? 'next' : 'prev',
          progress: 0.2,
        });
        scheduleSpringBack();
        return;
      }

      if (
        (movingDown && overscrollAccumRef.current < 0) ||
        (movingUp && overscrollAccumRef.current > 0)
      ) {
        overscrollAccumRef.current = 0;
      }

      const clampedStep = Math.sign(rawDeltaY) * Math.min(Math.abs(rawDeltaY), 68);
      overscrollAccumRef.current += clampedStep;

      const threshold = hasInternalScroll
        ? SCROLLABLE_PAGE_THRESHOLD
        : SHORT_PAGE_THRESHOLD;
      const progress = Math.min(1, Math.abs(overscrollAccumRef.current) / threshold);

      if (progress >= 1) {
        goToScreen(movingDown ? currentIdx + 1 : currentIdx - 1);
      } else {
        // 实时双曲正切弹性阻尼位移：手指一动画面即刻轻盈响应
        const pullSign = movingDown ? -1 : 1;
        const dampedPull =
          pullSign * Math.tanh((progress * 1.35)) * 34;
        pullPxRef.current = dampedPull;
        setPullOffsetPx(dampedPull);
        setOverscrollHint({
          direction: movingDown ? 'next' : 'prev',
          progress,
        });
        scheduleSpringBack();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (disabled || transitioningRef.current) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        (e.target as HTMLElement | null)?.isContentEditable
      ) {
        return;
      }

      if (e.key === 'PageDown' || (e.altKey && e.key === 'ArrowDown')) {
        e.preventDefault();
        goToScreen(activeIndexRef.current + 1);
      } else if (e.key === 'PageUp' || (e.altKey && e.key === 'ArrowUp')) {
        e.preventDefault();
        goToScreen(activeIndexRef.current - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        goToScreen(0);
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    disabled,
    getScrollContainer,
    goToScreen,
    resetOverscrollImmediate,
    springBackPull,
    stopSpring,
    totalScreens,
  ]);

  return {
    activeIndex,
    isTransitioning,
    overscrollHint,
    pullOffsetPx,
    goToScreen,
  };
}
