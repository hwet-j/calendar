import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dueLabel, KIND_LABEL, type Memo } from '../lib/memo';
import { R, Theme, useTheme } from './theme';

export const KIND_ICON = { todo: 'checkbox-outline', log: 'create-outline', goal: 'flag-outline' } as const;

/** 메모 한 줄. 왼쪽을 누르면 완료, 나머지를 누르면 연다 */
export const MemoRow = React.memo(function MemoRow({ memo, today, onOpen, onToggle }: {
  memo: Memo; today: string; onOpen: (id: string) => void; onToggle: (m: Memo) => void;
}) {
  const t = useTheme();
  const s = useMemo(() => styles(t), [t]);
  const due = dueLabel(memo, today);
  const first = memo.text.split('\n')[0];
  return (
    <View style={s.card}>
      {memo.kind === 'log' ? (
        <View style={s.check}><Ionicons name={KIND_ICON.log} size={20} color={t.sub} /></View>
      ) : (
        <Pressable style={s.check} onPress={() => onToggle(memo)} hitSlop={6} accessibilityRole="checkbox" accessibilityState={{ checked: !!memo.done }} accessibilityLabel={`${first} 완료`}>
          <Ionicons name={memo.done ? 'checkmark-circle' : memo.kind === 'goal' ? 'flag-outline' : 'ellipse-outline'} size={24} color={memo.done ? t.faint : t.primary} />
        </Pressable>
      )}
      <Pressable style={s.body} onPress={() => onOpen(memo.id)} accessibilityRole="button" accessibilityLabel={`${KIND_LABEL[memo.kind]}, ${first}`}>
        <Text style={[s.text, !!memo.done && s.doneT]} numberOfLines={4}>{memo.text}</Text>
        {due && <Text style={[s.due, due.late && { color: t.danger }]}>{due.text}</Text>}
      </Pressable>
    </View>
  );
});

const styles = (t: Theme) => StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: t.card, borderRadius: R.md, boxShadow: t.shadow },
  check: { width: 48, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minHeight: 50, justifyContent: 'center', paddingVertical: 12, paddingRight: 14, gap: 3 },
  text: { fontSize: 16, lineHeight: 22, color: t.text },
  doneT: { color: t.sub, textDecorationLine: 'line-through' },
  due: { fontSize: 12, fontWeight: '600', color: t.sub },
});
