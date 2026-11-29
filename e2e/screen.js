// What is on the screen right now, and how to use it (reads React's tree of components).
const isHost = (f) => typeof f.type === 'string';

function walk(fiber, visit) {
  for (let f = fiber; f; f = f.sibling) {
    if (visit(f) !== false) walk(f.child, visit);
  }
}

const hiddenStyle = (style) => (Array.isArray(style) ? style.some(hiddenStyle) : style?.display === 'none');

export function makeScreen({ roots, dialogs }) {
  // every component that can be seen (screens underneath the top one have display: none)
  const all = (match) => {
    const found = [];
    roots.forEach((root) => walk(root.current, (f) => {
      if (isHost(f) && hiddenStyle(f.memoizedProps?.style)) return false;
      if (match(f.memoizedProps ?? {}, f)) found.push(f);
      return true;
    }));
    return found;
  };
  const textOf = (f) => {
    if (f.tag === 6) return String(f.memoizedProps);
    const own = f.memoizedProps?.children;
    if (isHost(f) && (typeof own === 'string' || typeof own === 'number')) return String(own);
    let text = '';
    for (let c = f.child; c; c = c.sibling) text += textOf(c);
    return text;
  };
  const texts = () => all((_, f) => isHost(f) && /Text/.test(f.type) && !/TextInput/.test(f.type)).map(textOf).filter(Boolean);
  const textFibers = (wanted) => all((_, f) => isHost(f) && /Text/.test(f.type) && !/TextInput/.test(f.type) && matches(textOf(f), wanted));
  const matches = (text, wanted) => (wanted instanceof RegExp ? wanted.test(text) : text === wanted);
  const has = (wanted) => texts().some((t) => matches(t, wanted));
  const byId = (id) => all((p) => p.testID === id);

  const pressableAbove = (fiber, prop) => {
    for (let f = fiber; f; f = f.return) {
      const p = f.memoizedProps;
      if (p && typeof p[prop] === 'function') return p.disabled ? null : p;
    }
    return null;
  };
  const event = { nativeEvent: {}, persist() {}, preventDefault() {}, stopPropagation() {} };
  // the one drawn last is the one on top
  const pressTargets = (wanted) => textFibers(wanted).map((f) => pressableAbove(f, 'onPress')).filter(Boolean);
  const idTargets = (id, prop = 'onPress') => {
    const found = [];
    byId(id).forEach((f) => {
      if (typeof f.memoizedProps[prop] === 'function' && !f.memoizedProps.disabled) found.push(f.memoizedProps);
    });
    return found;
  };

  return {
    all, texts, has, byId, dialogs,
    canPress: (wanted) => pressTargets(wanted).length > 0,
    press: (wanted) => pressTargets(wanted).at(-1).onPress(event),
    idTargets,
    pressId: (id) => idTargets(id)[0].onPress(event),
    labelled: (label) => all((p) => p.accessibilityLabel === label && typeof p.onPress === 'function'),
    pressLabel(label) { this.labelled(label).at(-1).memoizedProps.onPress(event); },
    field: (label) => all((p) => typeof p.onChangeText === 'function' && p.label === label).at(-1)?.memoizedProps,
    withProps: (...names) => all((p) => names.every((n) => p[n] !== undefined)).at(-1)?.memoizedProps,
    navigator: () => all((p) => p.value && typeof p.value.push === 'function' && typeof p.value.popToRoot === 'function')[0]?.memoizedProps.value,
  };
}
