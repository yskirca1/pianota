import type { Song } from '../songs/types';
import type { SessionResult } from '../practice/session';
import { h, show, orgPanel } from './dom';
import { starText, percentText } from './format';

export type ResultOptions = {
  song: Song;
  result: SessionResult;
  /** Show "Yeni rekor!". */
  record: boolean;
  onReplay: () => void;
  onList: () => void;
};

/** Stars, accuracy and record note after a finished song. */
export function showResult(root: HTMLElement, o: ResultOptions): void {
  show(
    root,
    orgPanel([
      h('p', { class: 'line', text: o.song.title }),
      h('p', { class: 'big stars-big', text: starText(o.result.stars) }),
      h('p', { class: 'line center', text: `Doğruluk ${percentText(o.result.accuracy)}` }),
      o.record ? h('p', { class: 'status ok', text: 'Yeni rekor!' }) : null,
    ].filter((n): n is HTMLParagraphElement => n !== null)),
    h('button', { class: 'primary', text: 'Tekrar çal', onclick: o.onReplay }),
    h('button', { class: 'secondary', text: 'Şarkı listesi', onclick: o.onList }),
  );
}
