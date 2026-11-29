import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';

// PRESENTATION - a small screen stack, with no library. It works like Flutter's Navigator:
//   const result = await nav.push(SomeScreen, { prop })   opens a screen and waits until it closes
//   nav.pop(result)                                       closes the top screen and hands back a result
//   nav.popToRoot()                                       closes everything
// The Android back button closes the top screen. Screens underneath stay mounted, so they keep their state.

const NavContext = createContext(null);
const FocusContext = createContext(true);

export const useNav = () => useContext(NavContext);
// true when this screen (or tab) is the one the user can see. Used to stop video in hidden screens.
export const useIsFocused = () => useContext(FocusContext);

export function Focus({ focused, children }) {
  const parent = useIsFocused();
  return <FocusContext.Provider value={parent && focused}>{children}</FocusContext.Provider>;
}

// A new screen slides up a little and fades in, like an Android activity.
function Entering({ children }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 180, useNativeDriver: true }).start();
  }, [progress]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  return <Animated.View style={{ flex: 1, opacity: progress, transform: [{ translateY }] }}>{children}</Animated.View>;
}

// `overlay` is drawn above every screen (the new-alert pop-up).
export function Navigator({ children, overlay }) {
  const theme = useTheme();
  const [stack, setStack] = useState([]);
  const stackRef = useRef(stack);
  const nextKey = useRef(1);

  const nav = useMemo(() => {
    const update = (next) => {
      stackRef.current = next;
      setStack(next);
    };
    return {
      push(Component, props = {}) {
        return new Promise((resolve) => {
          update([...stackRef.current, { key: nextKey.current++, Component, props, resolve }]);
        });
      },
      pop(result) {
        const top = stackRef.current[stackRef.current.length - 1];
        if (!top) return;
        update(stackRef.current.slice(0, -1));
        top.resolve(result);
      },
      popToRoot() {
        const closed = stackRef.current;
        update([]);
        [...closed].reverse().forEach((screen) => screen.resolve(undefined));
      },
    };
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stackRef.current.length === 0) return false; // let Android leave the app
      nav.pop();
      return true;
    });
    return () => subscription.remove();
  }, [nav]);

  return (
    <NavContext.Provider value={nav}>
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <View style={[StyleSheet.absoluteFill, stack.length > 0 && styles.hidden]}>
          <FocusContext.Provider value={stack.length === 0}>{children}</FocusContext.Provider>
        </View>
        {stack.map(({ key, Component, props }, index) => {
          const isTop = index === stack.length - 1;
          return (
            <View key={key} style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.background }, !isTop && styles.hidden]}>
              <FocusContext.Provider value={isTop}>
                <Entering>
                  <Component {...props} />
                </Entering>
              </FocusContext.Provider>
            </View>
          );
        })}
        {overlay}
      </View>
    </NavContext.Provider>
  );
}

const styles = StyleSheet.create({ hidden: { display: 'none' } });
