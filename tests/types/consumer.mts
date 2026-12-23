import { signal } from '@johnhenry/signalle';
import type { Signal } from '@johnhenry/signalle';
import { bind, bindClass } from '@johnhenry/signalle/dom';
import { createBroadcastSignal } from '@johnhenry/signalle/broadcast';
import type { BroadcastSignal } from '@johnhenry/signalle/broadcast';

declare const input: HTMLInputElement;

bind<string>(input, { property: 'value', events: ['input'], twoWay: true });
bind<boolean>(input, { property: 'checked' });
bindClass(input, 'on', signal(true));

const count: Signal<number> = signal(0);
const version: number = count.version;
count.dispose();
count[Symbol.dispose]();

const shared: BroadcastSignal<number> = createBroadcastSignal(version);
shared.dispose();
