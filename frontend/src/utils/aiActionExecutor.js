// Shared safe executor for real CYBER SHIELD AI voice & text commands

export function executeAiAction(action, { navigate, theme, toggleTheme, lang, toggleLang, onEndCall } = {}) {
  if (!action || !action.type) return false;
  if (action.type === 'open_camera') {
    window.dispatchEvent(new CustomEvent('cs-open-camera', { detail: { autoDescribe: false } }));
    return true;
  }
  if (action.type === 'describe_camera') {
    window.dispatchEvent(new CustomEvent('cs-open-camera', { detail: { autoDescribe: true } }));
    return true;
  }
  if (action.type === 'navigate' && action.target && typeof navigate === 'function') {
    navigate(action.target);
    return true;
  }
  if (action.type === 'set_theme' && typeof toggleTheme === 'function') {
    if (action.target && action.target !== theme) toggleTheme();
    return true;
  }
  if (action.type === 'set_lang' && typeof toggleLang === 'function') {
    if (action.target && action.target !== lang) toggleLang();
    return true;
  }
  if (action.type === 'end_call' && typeof onEndCall === 'function') {
    setTimeout(() => onEndCall(), 1600);
    return true;
  }
  return false;
}
