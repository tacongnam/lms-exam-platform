import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { calculateLevelFromXp } from '@/lib/learning/xp';

const claimSchema = z.object({
  questId: z.string().uuid(),
});

async function computeQuestCounts(admin: ReturnType<typeof createAdminSupabaseClient>, userId: string) {
  const [examsRes, tasksRes, mistakesRes, focusRes] = await Promise.all([
    admin
      .from('exam_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('student_id', userId)
      .neq('status', 'in_progress'),
    admin
      .from('study_tasks')
      .select('id', { count: 'exact', head: true })
      .eq('student_id', userId)
      .eq('is_completed', true),
    admin
      .from('mistake_notebook')
      .select('id', { count: 'exact', head: true })
      .eq('student_id', userId)
      .not('last_reviewed_at', 'is', null),
    admin
      .from('study_sessions')
      .select('duration_minutes')
      .eq('student_id', userId)
      .eq('mode', 'focus'),
  ]);

  const totalFocusMins = (focusRes.data ?? []).reduce(
    (sum, s) => sum + Number(s.duration_minutes ?? 0),
    0
  );

  return {
    complete_exams: examsRes.count ?? 0,
    complete_tasks: tasksRes.count ?? 0,
    review_mistakes: mistakesRes.count ?? 0,
    focus_minutes: totalFocusMins,
  };
}

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminSupabaseClient();

  const [{ data: quests }, { data: progressRows }, { data: xpRows }, counts] = await Promise.all([
    admin.from('learning_quests').select('*').eq('is_active', true).order('created_at'),
    admin.from('student_quest_progress').select('*').eq('student_id', user.id),
    admin.from('xp_transactions').select('*').eq('student_id', user.id).order('created_at', { ascending: false }),
    computeQuestCounts(admin, user.id),
  ]);

  const claimedMap = new Map((progressRows ?? []).map((p) => [p.quest_id, p]));
  const totalXp = (xpRows ?? []).reduce((sum, x) => sum + Number(x.amount ?? 0), 0);
  const levelInfo = calculateLevelFromXp(totalXp);

  const enrichedQuests = (quests ?? []).map((q) => {
    const actualCount = counts[q.condition_type as keyof typeof counts] ?? 0;
    const progressRecord = claimedMap.get(q.id);
    const isClaimed = Boolean(progressRecord?.claimed_at);
    const isExpired = Boolean(q.deadline_at && new Date() > new Date(q.deadline_at));
    const status = isClaimed
      ? 'completed'
      : isExpired
      ? 'expired'
      : actualCount >= q.target_count
      ? 'in_progress'
      : actualCount > 0
      ? 'in_progress'
      : 'available';

    return {
      ...q,
      actualProgress: Math.min(q.target_count, actualCount),
      canClaim: !isClaimed && !isExpired && actualCount >= q.target_count,
      isClaimed,
      computedStatus: status,
    };
  });

  return NextResponse.json({
    quests: enrichedQuests,
    levelInfo,
    xpHistory: (xpRows ?? []).slice(0, 20),
  });
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = claimSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Dữ liệu không hợp lệ' }, { status: 400 });

  const admin = createAdminSupabaseClient();
  const { data: quest } = await admin
    .from('learning_quests')
    .select('*')
    .eq('id', parsed.data.questId)
    .eq('is_active', true)
    .single();

  if (!quest) return NextResponse.json({ error: 'Không tìm thấy nhiệm vụ' }, { status: 404 });
  if (quest.deadline_at && new Date() > new Date(quest.deadline_at)) {
    return NextResponse.json({ error: 'Nhiệm vụ đã hết hạn' }, { status: 400 });
  }

  // Server-side verification of actual activity counts
  const counts = await computeQuestCounts(admin, user.id);
  const actualCount = counts[quest.condition_type as keyof typeof counts] ?? 0;
  if (actualCount < quest.target_count) {
    return NextResponse.json(
      { error: `Chưa đủ điều kiện (${actualCount}/${quest.target_count})` },
      { status: 400 }
    );
  }

  // Insert xp_transaction first (UNIQUE(student_id, source_type, source_id) prevents duplicate claims)
  const { error: xpErr } = await admin.from('xp_transactions').insert({
    student_id: user.id,
    amount: quest.reward_xp,
    source_type: 'quest',
    source_id: quest.id,
    description: `Hoàn thành nhiệm vụ: ${quest.title}`,
  });

  if (xpErr) {
    return NextResponse.json({ error: 'Bạn đã nhận thưởng nhiệm vụ này rồi' }, { status: 409 });
  }

  await admin.from('student_quest_progress').upsert(
    {
      quest_id: quest.id,
      student_id: user.id,
      status: 'completed',
      current_progress: quest.target_count,
      claimed_at: new Date().toISOString(),
    },
    { onConflict: 'quest_id,student_id' }
  );

  return NextResponse.json({ ok: true, awardedXp: quest.reward_xp });
}
