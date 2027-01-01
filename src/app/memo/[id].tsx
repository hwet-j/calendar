import DateTimePicker from '@react-native-community/datetimepicker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { R, Theme, useTheme } from '../../components/theme';
import { Button, Pill, Row, Section } from '../../components/ui';
import { dayKey } from '../../lib/dates';
import { dateLabel, keyToDate, KIND_LABEL, KINDS, MAX_TEXT, mergeEdit, newMemo, switchKind, toEventParams, toggleDone, type Memo, type MemoKind } from '../../lib/memo';
import { useMemos } from '../../lib/memoStore';
import { uid } from '../../lib/store';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/memo'));

export default function MemoScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ready, memos } = useMemos();
  // 들어올 때 있던 메모만 연다 (여기서 지운 뒤 닫히는 동안에는 그대로 둔다)
  const [found, setFound] = useState<boolean | null>(null);
  if (ready && found === null) setFound(id === 'new' || memos.some((m) => m.id === id));
  if (found === null) return null;
  if (found) return <MemoForm />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
      <Stack.Screen options={{ title: '메모' }} />
      <Text style={{ color: t.text, fontSize: 16 }}>지워졌거나 없는 메모예요</Text>
      <Button text="닫기" kind="soft" onPress={leave} />
    </View>
  );
}

/** 따로 저장을 누르지 않고 뒤로 가도 적은 내용은 남는다 */
function MemoForm() {
  const t = useTheme();
  const s = useMemo(() => styles(t), [t]);
  const insets = useSafeAreaInsets();
  const p = useLocalSearchParams<{ id: string; kind?: string; date?: string }>();
  const { memos, updateMemo, deleteMemo } = useMemos();
  const today = dayKey(new Date());
  const [orig] = useState(() => memos.find((m) => m.id === p.id));
  const [m, setM] = useState<Memo>(() => orig ?? newMemo(uid(), KINDS.includes(p.kind as MemoKind) ? (p.kind as MemoKind) : 'todo', '', new Date(),
    /^\d{4}-\d{2}-\d{2}$/.test(p.date ?? '') ? p.date : undefined));
  const [picking, setPicking] = useState(false);

  /** 종류를 바꾸기 전의 날짜·완료 */
  const stash = useRef({});
  /** 마지막으로 저장한 상태: 화면의 값(edit)과 저장된 메모(base) */
  const saved = useRef<{ edit?: Memo; base?: Memo }>({ edit: orig, base: orig });
  /** 바뀐 내용이 있으면 저장한다. 글을 모두 지운 채 닫으면 원래 메모를 그대로 둔다 */
  const keep = (closing = false) => {
    const text = m.text.trim();
    // 새 메모가 앱이 뒤로 갈 때 저장됐는데, 돌아와 글을 다 지우고 닫으면 남기지 않는다
    if (closing && !text && !orig && saved.current.base) return deleteMemo(m.id);
    if (!text || m === saved.current.edit) return;
    const edit = { ...m, text, updatedAt: new Date().toISOString() }, { base } = saved.current;
    updateMemo(m.id, (cur) => mergeEdit(cur, base, edit, today));
    saved.current = { edit: m, base: edit };
  };
  const last = useRef<((closing?: boolean) => void) | null>(null);
  useEffect(() => { last.current = keep; });
  const handled = useRef(false);
  // 닫힐 때, 그리고 앱이 뒤로 갈 때 저장한다 (뒤에 있는 동안 안드로이드가 앱을 끌 수 있다)
  useEffect(() => {
    const flush = (closing: boolean) => { if (!handled.current) last.current?.(closing); };
    const sub = AppState.addEventListener('change', (st) => { if (st !== 'active') flush(false); });
    return () => { sub.remove(); flush(true); };
  }, []);

  const save = () => {
    if (!m.text.trim()) return Alert.alert('내용을 적어 주세요');
    handled.current = true; keep(); leave();
  };
  const toEvent = () => {
    if (!m.text.trim()) return Alert.alert('내용을 적어 주세요');
    // 일정 화면에서 저장을 눌러야 일정이 되고, 그때 이 메모는 사라진다
    handled.current = true; keep();
    router.replace({ pathname: '/event/[id]', params: { id: 'new', ...toEventParams(m) } });
  };
  const remove = () => Alert.alert('메모 삭제', '이 메모를 삭제할까요?', [
    { text: '취소', style: 'cancel' },
    { text: '삭제', style: 'destructive', onPress: () => { handled.current = true; deleteMemo(m.id); leave(); } },
  ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{
        title: orig ? KIND_LABEL[m.kind] : '새 메모',
        headerRight: () => <Pressable onPress={save} hitSlop={12} accessibilityRole="button" accessibilityLabel="위쪽 저장"><Text style={{ color: t.primary, fontWeight: '800', fontSize: 16 }}>저장</Text></Pressable>,
      }} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
        <TextInput style={s.text} multiline placeholder="내용" placeholderTextColor={t.faint} value={m.text} maxLength={MAX_TEXT}
          onChangeText={(text) => setM((x) => ({ ...x, text }))} autoFocus={!orig} accessibilityLabel="메모 내용" />
        <Section title="종류">
          <View style={s.wrap}>{KINDS.map((k) => <Pill key={k} text={KIND_LABEL[k]} on={m.kind === k} onPress={() => setM(switchKind(m, k, stash.current, today))} />)}</View>
        </Section>
        {m.kind === 'goal' ? (
          <Section>
            <Row icon="checkmark-circle-outline" label="이뤘어요" last right={<Switch value={!!m.done} onValueChange={() => setM((x) => toggleDone(x))} trackColor={{ true: t.primary }} />} />
          </Section>
        ) : (
          <Section>
            <Row icon="calendar-outline" label={m.kind === 'log' ? '날짜' : '기한'} last={m.kind === 'log'} onPress={() => setPicking(true)}
              right={<Text style={s.val}>{m.date ? dateLabel(m.date, today) : '없음'}</Text>} />
            {m.kind === 'todo' && m.date && <Row icon="close-outline" label="기한 없애기" onPress={() => setM((x) => ({ ...x, date: undefined }))} />}
            {m.kind === 'todo' && <Row icon="checkmark-circle-outline" label="완료" last right={<Switch value={!!m.done} onValueChange={() => setM((x) => toggleDone(x))} trackColor={{ true: t.primary }} />} />}
          </Section>
        )}
        {picking && (
          <DateTimePicker value={m.date ? keyToDate(m.date) : new Date()} mode="date" display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onValueChange={(_, d) => { if (Platform.OS === 'android') setPicking(false); setM((x) => ({ ...x, date: dayKey(d) })); }} onDismiss={() => setPicking(false)} />
        )}
        <View style={{ gap: 8 }}>
          <Button text="저장" onPress={save} />
          {m.kind !== 'log' && <Button text="일정으로 옮기기" icon="calendar-outline" kind="soft" onPress={toEvent} />}
          {orig && <Button text="삭제" kind="danger" onPress={remove} />}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = (t: Theme) => StyleSheet.create({
  text: { minHeight: 120, fontSize: 18, lineHeight: 26, color: t.text, backgroundColor: t.card, borderRadius: R.md, padding: 16, textAlignVertical: 'top', boxShadow: t.shadow },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 12 },
  val: { fontSize: 15, color: t.primary, fontWeight: '600' },
});
