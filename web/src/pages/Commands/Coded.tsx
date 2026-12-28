import {Fragment} from 'react';

/** A text in which what stands between backticks is code. */
export const Coded = ({text}: {text: string}) => text.split('`').map((part, n) => n % 2 ? <code key={n}>{part}</code> : <Fragment key={n}>{part}</Fragment>);
