/** 메모 저장소: 읽기에 실패하면 빈 목록으로 덮어쓰지 않고, 깨진 내용은 따로 보관한다 */
const mockDisk = new Map<string, string>();
let mockFail = false;
const mockAlert = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k: string) => { if (mockFail) throw new Error('io'); return mockDisk.get(k) ?? null; },
  setItem: async (k: string, v: string) => { mockDisk.set(k, v); },
}));
import React from 'react';
import { Alert } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { newMemo } from '../src/lib/memo';
import { MEMO_KEY, MemoProvider, useMemos } from '../src/lib/memoStore';

let cur: ReturnType<typeof useMemos>;
const Probe = () => { cur = useMemos(); return null; };
const open = async () => { await act(async () => { TestRenderer.create(<MemoProvider><Probe /></MemoProvider>); }); };
beforeEach(() => { mockDisk.clear(); mockFail = false; mockAlert.mockClear(); jest.spyOn(Alert, 'alert').mockImplementation(mockAlert); });

test('저장하고 다시 열면 그대로 있고, 지우면 사라진다', async () => {
  await open();
  const a = newMemo('a', 'todo', '전구 사기'), b = newMemo('b', 'goal', '여행');
  await act(async () => { cur.saveMemo(a); cur.saveMemo(b); });
  await act(async () => { cur.saveMemo({ ...a, text: '전구 두 개' }); });
  await open();
  expect(cur.memos.map((m) => m.text)).toEqual(['전구 두 개', '여행']);
  await act(async () => { cur.deleteMemo('a'); });
  await open();
  expect(cur.memos.map((m) => m.id)).toEqual(['b']);
});

test('깨진 내용은 보관하고 알린다. 읽지 못했으면 아무것도 덮어쓰지 않는다', async () => {
  mockDisk.set(MEMO_KEY, '{"memos":[');
  await open();
  expect([cur.ready, mockDisk.get(`${MEMO_KEY}/broken`), mockAlert.mock.calls.length]).toEqual([true, '{"memos":[', 1]);

  mockDisk.set(MEMO_KEY, JSON.stringify({ v: 1, memos: [newMemo('a', 'todo', '소중한 것')] }));
  const before = mockDisk.get(MEMO_KEY);
  mockFail = true;
  await open();
  expect([cur.ready, cur.failed]).toEqual([false, true]);
  await act(async () => { cur.saveMemo(newMemo('b', 'todo', 'x')); });
  expect(mockDisk.get(MEMO_KEY)).toBe(before);
});
