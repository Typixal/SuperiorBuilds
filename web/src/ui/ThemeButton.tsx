import {usePrefs} from '../state/prefs';
import {Icon} from './Icon';

export function ThemeButton({className}: {className?: string}) {
  const {theme, flipTheme} = usePrefs(), other = theme === 'dark' ? 'Switch to light' : 'Switch to dark';
  return <button type="button" className={className} onClick={flipTheme} aria-label={other} title={other}><Icon name="theme" /></button>;
}
