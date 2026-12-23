// `/broadcast` has no runtime `BroadcastSignal` export, so this must not compile.
import { BroadcastSignal } from '@johnhenry/signalle/broadcast';

new BroadcastSignal(0);
