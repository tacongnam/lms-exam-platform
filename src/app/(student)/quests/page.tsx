'use client';

import * as React from 'react';
import { Award, CheckCircle2, Sparkles, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface QuestItem {
  id: string;
  title: string;
  description: string;
  category: string;
  target_count: number;
  reward_xp: number;
  actualProgress: number;
  canClaim: boolean;
  isClaimed: boolean;
  computedStatus: string;
}

interface LevelInfo {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
}

interface XpHistoryRow {
  id: string;
  amount: number;
  description: string;
  created_at: string;
}

export default function StudentQuestsPage() {
  const { toast } = useToast();
  const [loading, setLoading] = React.useState(true);
  const [quests, setQuests] = React.useState<QuestItem[]>([]);
  const [levelInfo, setLevelInfo] = React.useState<LevelInfo>({
    level: 1,
    totalXp: 0,
    currentLevelXp: 0,
    nextLevelXp: 100,
    progressPercent: 0,
  });
  const [xpHistory, setXpHistory] = React.useState<XpHistoryRow[]>([]);
  const [claimingId, setClaimingId] = React.useState<string | null>(null);

  const ignoreLoadRef = React.useRef(false);

  async function loadQuests() {
    setLoading(true);
    try {
      const res = await fetch('/api/quests/claim');
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Lỗi tải nhiệm vụ & XP', description: data.error, variant: 'destructive' });
        return;
      }
      if (!ignoreLoadRef.current) {
        setQuests(data.quests ?? []);
        if (data.levelInfo) setLevelInfo(data.levelInfo);
        setXpHistory(data.xpHistory ?? []);
      }
    } finally {
      if (!ignoreLoadRef.current) {
        setLoading(false);
      }
    }
  }

  React.useEffect(() => {
    ignoreLoadRef.current = false;
    (async () => {
      await loadQuests();
    })();
    return () => { ignoreLoadRef.current = true; };
  }, []);

  async function claimQuest(questId: string) {
    setClaimingId(questId);
    try {
      const res = await fetch('/api/quests/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Chưa thể nhận thưởng', description: data.error, variant: 'destructive' });
        return;
      }
      toast({
        title: `Nhận thành công +${data.awardedXp} XP!`,
        variant: 'success',
      });
      loadQuests();
    } finally {
      setClaimingId(null);
    }
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Nhiệm vụ học tập & Cấp độ XP</h1>
        <p className="text-base text-muted-foreground">
          Hoàn thành nhiệm vụ từ hoạt động học tập thực tế để tích lũy XP (tách biệt hoàn toàn với điểm thi).
        </p>
      </div>

      {/* Level Progress Card */}
      <Card>
        <CardContent className="pt-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="h-12 w-12 rounded-2xl bg-[var(--role-primary)] text-white flex items-center justify-center font-bold text-lg">
                Lv.{levelInfo.level}
              </span>
              <div>
                <p className="font-bold text-lg">Tổng tích lũy: {levelInfo.totalXp} XP</p>
                <p className="text-sm text-muted-foreground">
                  Còn {levelInfo.nextLevelXp - levelInfo.currentLevelXp} XP nữa để lên Cấp {levelInfo.level + 1}
                </p>
              </div>
            </div>
            <Badge variant="outline" className="gap-1.5 text-sm px-3 py-1">
              <Trophy className="h-4 w-4 text-amber-500" />
              {quests.filter((q) => q.isClaimed).length}/{quests.length} nhiệm vụ đã hoàn thành
            </Badge>
          </div>
          <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--role-primary)] transition-all"
              style={{ width: `${levelInfo.progressPercent}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <p className="text-base text-muted-foreground">Đang tải nhiệm vụ học tập...</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {quests.map((q) => (
            <Card key={q.id} className={q.isClaimed ? 'border-emerald-400/50 bg-emerald-500/5' : ''}>
              <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                <div>
                  <CardTitle className="text-base">{q.title}</CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">{q.description}</p>
                </div>
                <Badge variant="secondary" className="shrink-0">
                  +{q.reward_xp} XP
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Tiến độ thực tế</span>
                    <span>
                      {q.actualProgress}/{q.target_count}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: `${Math.min(100, Math.round((q.actualProgress / q.target_count) * 100))}%`,
                      }}
                    />
                  </div>
                </div>

                {q.isClaimed ? (
                  <Button disabled size="sm" variant="outline" className="w-full gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Đã nhận thưởng
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    disabled={!q.canClaim || claimingId === q.id}
                    onClick={() => claimQuest(q.id)}
                    className="w-full gap-1.5"
                  >
                    <Sparkles className="h-4 w-4" />
                    {claimingId === q.id
                      ? 'Đang xác nhận...'
                      : q.canClaim
                      ? `Nhận +${q.reward_xp} XP`
                      : 'Chưa đủ điều kiện'}
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Award className="h-5 w-5 text-primary" />
            Lịch sử nhận XP
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {xpHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có giao dịch XP nào.</p>
          ) : (
            xpHistory.map((row) => (
              <div key={row.id} className="flex items-center justify-between border-b pb-2 last:border-0 text-sm">
                <span>{row.description}</span>
                <div className="flex items-center gap-3">
                  <Badge variant="success">+{row.amount} XP</Badge>
                  <span className="text-xs text-muted-foreground">
                    {new Date(row.created_at).toLocaleDateString('vi-VN')}
                  </span>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
