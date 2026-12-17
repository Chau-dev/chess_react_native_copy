/* eslint-disable no-undef */
jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: {
      View,
      createAnimatedComponent: (C) => C,
    },
    useSharedValue: (v) => ({ value: v }),
    useAnimatedStyle: (fn) => fn(),
    withTiming: (v) => v,
    withSpring: (v) => v,
    withDelay: (_d, v) => v,
    withSequence: (...args) => args[args.length - 1],
    withRepeat: (v) => v,
    runOnJS: (fn) => fn,
    Easing: { bezier: () => () => 0 },
  };
});

jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn, ...args) => fn(...args),
  runOnJS: (fn) => fn,
}));

jest.mock('react-native-gesture-handler', () => {
  const React = require('react');
  const { View } = require('react-native');
  const chainable = () => {
    const obj = {
      enabled: () => obj,
      minDistance: () => obj,
      onBegin: () => obj,
      onUpdate: () => obj,
      onEnd: () => obj,
      onFinalize: () => obj,
    };
    return obj;
  };
  return {
    GestureHandlerRootView: View,
    GestureDetector: ({ children }) => children,
    Gesture: { Pan: chainable },
  };
});

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaProvider: ({ children }) => children,
    SafeAreaView: View,
  };
});

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
}));

jest.mock('react-native-svg', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: View,
    Svg: View,
    SvgXml: View,
    SvgAst: View,
    parse: () => null,
    Defs: View,
    LinearGradient: View,
    Mask: View,
    Rect: View,
    Circle: View,
    Polygon: View,
    Path: View,
    Stop: View,
  };
});

jest.mock('lottie-react-native', () => {
  const { View } = require('react-native');
  return View;
});

jest.mock('./src/assets/svgDrawables', () => ({
  SVG_DRAWABLES: new Proxy(
    {},
    {
      get: () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"></svg>',
    },
  ),
}));

jest.mock('./src/components/CoachAvatar', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    AnimatedCoachAvatar: (props) => React.createElement(View, props),
  };
});
