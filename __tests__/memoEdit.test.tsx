/** 메모 편집 화면: 저장을 누르지 않아도 남되, 그 사이 밖에서 지우거나 고친 것을 되돌리지 않는다 */
const mockDisk = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: async (k: string) => mockDisk.get(k) ?? null, setItem: async (k: string, v: string) => { mockDisk.set(k, v); } }));
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ router: { back() {}, replace() {}, canGoBack: () => true }, Stack: { Screen: () => null }, useLocalSearchParams: () => mockParams }));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/components/theme', () => { const a = jest.requireActual('../src/components/theme'); return { ...a, useTheme: () => a.light }; });
import React from 'react';
import { AppState } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import MemoScreen from '../src/app/memo/[id]';
import { dayKey } from '../src/lib/dates';
import { newMemo, type Memo } from '../src/lib/memo';
import { MEMO_KEY, MemoProvider, useMemos } from '../src/lib/memoStore';

let cur: ReturnType<typeof useMemos>;
const Probe = () => { cur = useMemos(); return null; };
const App = ({ edit }: { edit: boolean }) => <MemoProvider><Probe />{edit && <MemoScreen />}</MemoProvider>;
let root: TestRenderer.ReactTestRenderer;
let wake: ((s: string) => void)[] = [];
const open = async (list: Memo[], params: Record<string, string>) => {
  mockDisk.set(MEMO_KEY, JSON.stringify({ memos: list })); mockParams = params; wake = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, f: (s: string) => void) => { wake.push(f); return { remove() {} }; }) as never);
  await act(async () => { root = TestRenderer.create(<App edit />); });
};
const find = (label: string) => root.root.findAll((n) => n.props.accessibilityLabel === label && (n.props.onPress || n.props.onChangeText))[0];
const type = (text: string) => act(async () => { find('메모 내용').props.onChangeText(text); });
const kind = (label: string) => act(async () => { root.root.findAll((n) => n.props.text === label && n.props.onPress)[0].props.onPress(); });
const close = () => act(async () => { root.update(<App edit={false} />); });
const A = newMemo('a', 'todo', '첫번째', new Date('2026-12-01T12:00:00'));

test('고치다가 뒤로 가면 남고, 글을 다 지운 채 닫으면 원래대로 둔다', async () => {
  await open([A], { id: 'a' });
  await type('고침'); await close();
  expect(cur.memos.map((m) => m.text)).toEqual(['고침']);
  await open([A], { id: 'a' });
  await type(' '); await close();
  expect(cur.memos.map((m) => m.text)).toEqual(['첫번째']);
});

test('편집하는 사이 밖에서 지운 메모는 되살아나지 않는다', async () => {
  await open([A], { id: 'a' });
  await type('고침');
  await act(async () => { cur.deleteMemo('a'); });
  await close();
  expect(cur.memos).toEqual([]);
});

test('편집하는 사이 밖에서 고친 것은 여기서 바꾼 항목만 합친다', async () => {
  await open([A], { id: 'a' });
  await act(async () => { cur.saveMemo({ ...A, text: '나중 것' }); });
  await kind('목표·약속'); await close();
  expect(cur.memos.map((m) => [m.kind, m.text])).toEqual([['goal', '나중 것']]);
});

test('종류를 잘못 눌렀다 되돌리면 날짜와 완료가 그대로다', async () => {
  const log = newMemo('l', 'log', '기록', new Date('2026-05-02T12:00:00'));
  await open([log], { id: 'l' });
  await kind('할 일'); await kind('기록'); await close();
  expect(cur.memos[0].date).toBe('2026-05-02');
  const done = { ...newMemo('t', 'todo', '할 일', new Date('2026-05-02T12:00:00'), '2026-05-03'), done: '2026-05-03T01:00:00.000Z' };
  await open([done], { id: 't' });
  await kind('기록'); await kind('할 일'); await close();
  expect([cur.memos[0].date, cur.memos[0].done]).toEqual(['2026-05-03', done.done]);
});

test('적다가 앱이 뒤로 가면 바로 저장하고, 돌아와 이어 써도 하나만 남는다. 그 뒤 밖에서 지우면 되살아나지 않는다', async () => {
  await open([], { id: 'new', kind: 'log' });
  await type('적던 글');
  await act(async () => { wake.forEach((f) => f('background')); });
  expect(cur.memos.map((m) => [m.text, m.date])).toEqual([['적던 글', dayKey(new Date())]]);
  await type('적던 글 끝');
  await act(async () => { wake.forEach((f) => f('background')); });
  expect(cur.memos.map((m) => m.text)).toEqual(['적던 글 끝']);
  await act(async () => { cur.deleteMemo(cur.memos[0].id); });
  await type('더'); await close();
  expect(cur.memos).toEqual([]);
});

test('새 메모를 적다가 앱이 뒤로 갔다 온 뒤 글을 다 지우고 닫으면 남지 않는다', async () => {
  await open([A], { id: 'new' });
  await type('잘못 적음');
  await act(async () => { wake.forEach((f) => f('background')); });
  await type('');
  await act(async () => { wake.forEach((f) => f('background')); });
  expect(cur.memos).toHaveLength(2); // 아직 편집 중이므로 지우지 않는다
  await close();
  expect(cur.memos.map((m) => m.id)).toEqual(['a']);
});
