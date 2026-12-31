import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { addDays, dayKey, expand, fmtTime, sameDay, startOfDay } from '../lib/dates';
import { visibleEvents } from '../lib/filter';
import { holidayOf } from '../lib/holidays';
import type { AppState, Occurrence } from '../lib/types';

import { PALETTE, widgetScale, type Hex, type Pal, type WidgetTheme } from './palette';

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const ROW_H = 46; // 일정 카드 1개 높이(dp, 여백 포함)
const DAY_H = 20; // 날짜 제목 높이
const HEADER_H = 74;
const DAYS = 7;

export interface AgendaDay { day: Date; items: Occurrence[] }

/** 앞으로 7일의 일정을 날짜별로 묶는다. 이미 끝난 일정은 빼고, 전부터 이어지는 일정은 오늘에 넣는다 */
export function agendaDays(state: AppState, now: Date): AgendaDay[] {
  const today = startOfDay(now);
  const out: AgendaDay[] = [];
  for (const o of expand(visibleEvents(state), today, addDays(today, DAYS))) {
    if (o.event.allDay ? o.end < today : o.end < now) continue;
    const day = o.start < today ? today : startOfDay(o.start);
    const last = out[out.length - 1];
    if (last && sameDay(last.day, day)) last.items.push(o); else out.push({ day, items: [o] });
  }
  return out;
}

/** 위젯 크기(dp)에 들어가는 만큼만 남긴다. 적어도 일정 하나는 보여준다 */
export function fitAgenda(days: AgendaDay[], heightDp = 150, widthDp?: number): { days: AgendaDay[]; more: number } {
  const total = days.reduce((n, d) => n + d.items.length, 0);
  const fill = (room: number) => {
    const out: AgendaDay[] = [];
    let used = 0, n = 0;
    for (const d of days) {
      const items: Occurrence[] = [];
      used += DAY_H;
      for (const o of d.items) {
        if (n > 0 && used + ROW_H > room) break;
        items.push(o); n++; used += ROW_H;
      }
      if (items.length) out.push({ day: d.day, items });
      if (items.length < d.items.length) break;
    }
    return { days: out, more: total - n };
  };
  const room = heightDp - Math.round(HEADER_H * widgetScale(widthDp)) - 14;
  const all = fill(room);
  return all.more ? fill(room - 18) : all; // 다 못 넣으면 '더 보기' 줄 자리를 남긴다
}

interface Props { state: AppState; now?: Date; widthDp?: number; heightDp?: number; mode?: WidgetTheme }

export function AgendaWidget({ state, now = new Date(), widthDp, heightDp, mode = 'light' }: Props) {
  const c = PALETTE[mode];
  const sc = widgetScale(widthDp); // 위젯이 커지면 헤더도 적당히 커짐
  const r = (n: number) => Math.round(n * sc);
  const onPrimary = mode === 'light' ? '#FFFFFF' : '#0B0C10';
  const hol = holidayOf(now);
  const { days, more } = fitAgenda(agendaDays(state, now), heightDp, widthDp);
  const scope = state.activeProfileId ? state.profiles.find((p) => p.id === state.activeProfileId)?.name ?? '' : '모든 프로필';

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.bg, borderRadius: 24, padding: 14, flexDirection: 'column' }}
    >
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
        <TextWidget text={String(now.getDate())} style={{ fontSize: r(34), fontWeight: 'bold', color: c.text, marginRight: 10 }} />
        <FlexWidget style={{ flex: 1, flexDirection: 'column', marginRight: 8 }}>
          <TextWidget text={`${DOW[now.getDay()]}요일${hol ? ` · ${hol.name}` : ''}`} maxLines={1} truncate="END" style={{ fontSize: r(14), fontWeight: 'bold', color: hol ? c.sun : c.text }} />
          <TextWidget text={`${now.getMonth() + 1}월 · ${scope}`} style={{ fontSize: r(12), color: c.sub }} maxLines={1} truncate="END" />
        </FlexWidget>
        <FlexWidget
          clickAction="TOGGLE_MODE" accessibilityLabel="달력 보기로 전환"
          style={{ height: r(22), paddingHorizontal: r(9), borderRadius: r(11), backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center', marginRight: 6 }}
        >
          <TextWidget text="달력" style={{ fontSize: r(11), fontWeight: 'bold', color: c.primary }} />
        </FlexWidget>
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'calendarapp://event/new' }}
          accessibilityLabel="일정 추가"
          style={{ width: r(36), height: r(36), borderRadius: r(18), backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}
        >
          <TextWidget text="+" style={{ fontSize: r(22), fontWeight: 'bold', color: onPrimary }} />
        </FlexWidget>
      </FlexWidget>

      {days.length === 0 ? (
        <FlexWidget style={{ width: 'match_parent', flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <TextWidget text="일주일 안에 일정이 없어요" style={{ fontSize: 14, fontWeight: 'bold', color: c.text }} />
          <TextWidget text="여유로운 하루 보내세요" style={{ fontSize: 12, color: c.sub, marginTop: 2 }} />
        </FlexWidget>
      ) : (
        days.map(({ day, items }) => (
          <FlexWidget key={dayKey(day)} style={{ width: 'match_parent', flexDirection: 'column' }}>
            <FlexWidget
              clickAction="OPEN_URI" clickActionData={{ uri: `calendarapp://day/${dayKey(day)}` }} accessibilityLabel={`${day.getMonth() + 1}월 ${day.getDate()}일 열기`}
              style={{ width: 'match_parent', height: DAY_H, justifyContent: 'center', paddingHorizontal: 4 }}
            >
              <TextWidget text={dayTitle(day, now)} maxLines={1} style={{ fontSize: 11, fontWeight: 'bold', color: sameDay(day, now) ? c.primary : c.sub }} />
            </FlexWidget>
            {items.map((o, i) => <Item key={`${o.event.id}-${i}`} o={o} day={day} state={state} c={c} />)}
          </FlexWidget>
        ))
      )}

      {more > 0 && (
        <TextWidget text={`+ ${more}개 더 보기`} style={{ fontSize: 12, fontWeight: 'bold', color: c.primary, marginLeft: 4 }} />
      )}
    </FlexWidget>
  );
}

const dayTitle = (day: Date, now: Date) => {
  const date = `${day.getMonth() + 1}월 ${day.getDate()}일 (${DOW[day.getDay()]})`;
  return sameDay(day, now) ? '오늘' : sameDay(day, addDays(now, 1)) ? `내일 · ${date}` : date;
};

/** 그 날에 보이는 시간. 전날부터 이어지거나 다음 날로 넘어가면 그 날짜를 함께 적는다 */
function whenText(o: Occurrence, day: Date) {
  const md = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
  const oneDay = sameDay(o.start, o.end);
  if (o.event.allDay) return oneDay ? '종일' : `종일 · ${md(o.start)}–${md(o.end)}`;
  return `${sameDay(o.start, day) ? '' : `${md(o.start)} `}${fmtTime(o.start)}–${oneDay ? '' : `${md(o.end)} `}${fmtTime(o.end)}`;
}

function Item({ o, day, state, c }: { o: Occurrence; day: Date; state: AppState; c: Pal }) {
  const p = state.profiles.find((x) => x.id === o.event.profileId);
  const color = (o.event.color ?? p?.color ?? c.primary) as Hex;
  const when = `${whenText(o, day)}${o.event.location ? ` · ${o.event.location}` : ''}`;
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: `calendarapp://event/${o.event.id}` }}
      accessibilityLabel={o.event.title}
      style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', backgroundColor: c.item, borderRadius: 12, paddingVertical: 7, paddingHorizontal: 10, marginBottom: 6 }}
    >
      <FlexWidget style={{ width: 4, height: 28, borderRadius: 2, backgroundColor: color, marginRight: 10 }} />
      <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
        <TextWidget text={o.event.title} style={{ fontSize: 14, fontWeight: 'bold', color: c.text }} maxLines={1} truncate="END" />
        <TextWidget text={`${when}${p ? ` · ${p.name}` : ''}`} style={{ fontSize: 11, color: c.sub }} maxLines={1} truncate="END" />
      </FlexWidget>
    </FlexWidget>
  );
}
