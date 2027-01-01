import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KIND_ICON, MemoRow } from '../../components/MemoRow';
import { R, Theme, useTheme } from '../../components/theme';
import { useToday } from '../../components/useToday';
import { dayKey } from '../../lib/dates';
import { KIND_LABEL, KINDS, MAX_TEXT, memoRows, newMemo, toggleDone, type Memo, type MemoFilter, type MemoKind, type MemoRowItem } from '../../lib/memo';
import { useMemos } from '../../lib/memoStore';
import { uid } from '../../lib/store';

const FILTERS: [MemoFilter, string][] = [['all', '전체'], ['todo', '할 일'], ['log', '기록'], ['goal', '목표·약속']];
const open = (id: string) => router.push({ pathname: '/memo/[id]', params: { id } });
const EMPTY: Record<MemoFilter, [string, string]> = {
  all: ['아직 메모가 없어요', '위에 한 줄 적고 할 일 · 기록 · 목표·약속 중에서 골라 보세요'],
  todo: ['남은 할 일이 없어요', '기한은 넣어도 되고 안 넣어도 돼요'],
  log: ['아직 기록이 없어요', '있었던 일을 적으면 오늘 날짜로 저장되고 달력에도 보여요'],
  goal: ['아직 목표나 약속이 없어요', '기한 없이 마음에 두고 싶은 것을 적어 보세요'],
};

export default function MemoTab() {
  const t = useTheme();
  const s = useMemo(() => styles(t), [t]);
  const insets = useSafeAreaInsets();
  const { memos, ready, failed, saveMemo } = useMemos();
  const today = dayKey(useToday());
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<MemoFilter>('all');
  const [finding, setFinding] = useState(false);
  const [query, setQuery] = useState('');
  const [showDone, setShowDone] = useState(false);
  const rows = useMemo(() => memoRows(memos, filter, query, showDone, today), [memos, filter, query, showDone, today]);

  const closeFind = () => { setFinding(false); setQuery(''); };
  const add = (kind: MemoKind) => {
    if (!text.trim() || !ready) return;
    saveMemo(newMemo(uid(), kind, text));
    Haptics.selectionAsync().catch(() => {});
    setText('');
    // 방금 적은 것이 보이게 한다
    closeFind();
    if (filter !== 'all' && filter !== kind) setFilter(kind);
  };
  const toggle = useCallback((m: Memo) => { Haptics.selectionAsync().catch(() => {}); saveMemo(toggleDone(m)); }, [saveMemo]);
  const render = useCallback(({ item }: { item: MemoRowItem }) => {
    if (item.type === 'memo') return <MemoRow memo={item.memo} today={today} onOpen={open} onToggle={toggle} />;
    if (item.type === 'head') return <Text style={s.head} accessibilityRole="header">{item.title}  <Text style={s.headN}>{item.count}</Text></Text>;
    if (item.type === 'day') return <Text style={s.day}>{item.title}</Text>;
    return (
      <Pressable style={s.done} onPress={() => setShowDone((v) => !v)} disabled={!!query.trim()} accessibilityRole="button" accessibilityState={{ expanded: item.open }}>
        <Text style={s.doneT}>완료한 것 {item.count}개</Text>
        {!query.trim() && <Ionicons name={item.open ? 'chevron-up' : 'chevron-down'} size={16} color={t.sub} />}
      </Pressable>
    );
  }, [s, t, today, toggle, query]);

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.header}>
        <Text style={s.title}>메모</Text>
        <Pressable style={s.icon} onPress={() => (finding ? closeFind() : setFinding(true))} hitSlop={6} accessibilityRole="button" accessibilityLabel={finding ? '찾기 닫기' : '메모 찾기'}>
          <Ionicons name={finding ? 'close' : 'search'} size={22} color={t.text} />
        </Pressable>
      </View>
      {finding ? (
        <TextInput style={s.input} placeholder="지난 기록까지 찾기" placeholderTextColor={t.faint} value={query} onChangeText={setQuery} autoFocus returnKeyType="search" accessibilityLabel="찾을 말" />
      ) : (
        <TextInput style={s.input} placeholder="할 일, 있었던 일, 목표를 적어 보세요" placeholderTextColor={t.faint} value={text} onChangeText={setText} maxLength={MAX_TEXT}
          editable={ready} submitBehavior="submit" returnKeyType="done" onSubmitEditing={() => add(filter === 'all' ? 'todo' : filter)} accessibilityLabel="새 메모" />
      )}
      {/* 적는 동안에는 보기 버튼 대신 저장할 종류를 보여 준다 */}
      {!finding && !!text.trim() ? (
        <View style={s.kinds}>
          {KINDS.map((k) => (
            <Pressable key={k} style={s.kind} onPress={() => add(k)} accessibilityRole="button" accessibilityLabel={`${KIND_LABEL[k]}로 저장`}>
              <Ionicons name={KIND_ICON[k]} size={16} color={t.primary} />
              <Text style={s.kindT}>{KIND_LABEL[k]}</Text>
            </Pressable>
          ))}
        </View>
      ) : <View style={s.filters}>
        {FILTERS.map(([k, label]) => (
          <Pressable key={k} style={[s.chip, filter === k && { backgroundColor: t.text, borderColor: t.text }]} onPress={() => setFilter(k)} accessibilityRole="button" accessibilityLabel={`${label} 보기`} accessibilityState={{ selected: filter === k }}>
            <Text style={[s.chipT, filter === k && { color: t.bg }]}>{label}</Text>
          </Pressable>
        ))}
      </View>}
      <FlatList data={rows} keyExtractor={(r) => r.key} renderItem={render} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={failed ? (
          <Empty s={s} title="메모를 불러오지 못했어요" sub="앱을 완전히 닫았다가 다시 열어 주세요. 저장된 메모는 그대로 있어요." />
        ) : !ready ? undefined : query.trim() ? <Empty s={s} title="찾은 메모가 없어요" sub="다른 말로 찾아 보세요" /> : <Empty s={s} title={EMPTY[filter][0]} sub={EMPTY[filter][1]} />} />
    </View>
  );
}

function Empty({ s, title, sub }: { s: ReturnType<typeof styles>; title: string; sub: string }) {
  return <View style={s.empty}><Text style={s.emptyT}>{title}</Text><Text style={s.emptyS}>{sub}</Text></View>;
}

const styles = (t: Theme) => StyleSheet.create({
  root: { flex: 1, backgroundColor: t.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 12, paddingTop: 12, paddingBottom: 8 },
  title: { fontSize: 30, fontWeight: '800', color: t.text, letterSpacing: -0.5 },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  input: { marginHorizontal: 16, minHeight: 50, borderRadius: R.md, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, paddingHorizontal: 16, fontSize: 16, color: t.text },
  kinds: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 10 },
  kind: { flex: 1, flexDirection: 'row', gap: 5, height: 42, borderRadius: R.md, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' },
  kindT: { color: t.primary, fontWeight: '700', fontSize: 14 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: R.pill, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, justifyContent: 'center' },
  chipT: { fontSize: 14, fontWeight: '600', color: t.text },
  list: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 8 },
  head: { fontSize: 16, fontWeight: '800', color: t.text, marginTop: 10, marginLeft: 4 },
  headN: { fontSize: 13, fontWeight: '700', color: t.sub },
  day: { fontSize: 13, fontWeight: '700', color: t.sub, marginTop: 4, marginLeft: 4 },
  done: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, marginTop: 6, marginLeft: 4 },
  doneT: { fontSize: 14, fontWeight: '700', color: t.sub },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24, gap: 6 },
  emptyT: { fontSize: 16, fontWeight: '700', color: t.text },
  emptyS: { fontSize: 13, color: t.sub, textAlign: 'center', lineHeight: 19 },
});
