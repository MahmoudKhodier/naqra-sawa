/* Reports stay outside the circle's shared docs and offline cache. */
(function () {
  'use strict';
  const A = window.A;
  const { V, P, U, S, D, L } = A;
  const title = () => L('بلّغ', 'Report', 'أبلغ');
  const reasons = () => ({
    abuse: L('إساءة أو تهديد', 'Abuse or threats', 'إساءة أو تهديد'),
    spam: L('إزعاج أو إعلانات', 'Spam or ads', 'إزعاج أو إعلانات'),
    rights: L('حقوق نشر', 'Copyright', 'حقوق النشر'),
    other: L('سبب تاني', 'Other', 'سبب آخر'),
  });
  V.report = (kind, item) => V.menu(Object.entries(reasons()).map(([reason, t]) => ({
    ic: 'flag', t, v: reason, fn: async () => {
      try {
        const { error } = await P.sb().from('circle_reports').insert({ circle_id: A.CIRCLE.id, kind, item, reason });
        if (error) throw error;
        U.toast(L('البلاغ وصل للمشرفين', 'Report sent to moderators', 'وصل البلاغ إلى المشرفين'));
      } catch (e) {
        U.toast(L('البلاغ ما اتبعتش. جرّب تاني.', 'Could not send report. Try again.', 'تعذّر إرسال البلاغ. حاول مجددًا.'), 'warn');
      }
    },
  })), L('بلّغ صاحب الحلقة والمشرفين', 'Report to owner and admins', 'أبلغ مالك الحلقة والمشرفين'));
  V.reportItem = (kind, item) => ({ ic: 'flag', cls: 'report-item', t: title(), fn: () => V.report(kind, item) });
  V.addMemberMenu(uid => uid !== S.me && D.canWrite() && V.reportItem('member', uid));

  V.actions['content-rules'] = () => V.sheet({
    title: L('قواعد الحلقة', 'Circle rules', 'قواعد الحلقة'),
    html: [
      L('احترم غيرك. ممنوع التجريح والتهديد والتحرّش والاستغلال الجنسي.', 'Respect others. No insults, threats, harassment or sexual exploitation.', 'احترم الآخرين. يُمنع التجريح والتهديد والتحرش والاستغلال الجنسي.'),
      L('بلاش إعلانات أو رسايل مزعجة. شارك بس اللي معاك إذن تنشره.', 'No spam or ads. Share only what you have permission to publish.', 'تجنّب الإعلانات والرسائل المزعجة. لا تشارك إلا ما لك إذن بنشره.'),
      L('لو شفت مخالفة، افتح اختياراتها واضغط «بلّغ».', 'Use Report in the item’s options to alert moderators.', 'إذا رأيت مخالفة فاختر «أبلغ» من خياراتها.'),
    ].map(t => `<p class="lead">${t}</p>`).join(''),
  });

  let rows = [], channel;
  const staff = () => S.me && S.canEdit && A.CIRCLE;
  const refresh = async () => {
    if (!staff()) return;
    const { data } = await P.sb().from('circle_reports').select('*').eq('circle_id', A.CIRCLE.id).order('created_at', { ascending: false }).limit(60);
    if (data && staff() && (data.length || rows.length)) {
      rows = data;
      V.render();
    }
  };
  D.onChange(() => {
    if (staff() && !channel) {
      channel = P.sb().channel('reports-' + A.CIRCLE.id)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'circle_reports', filter: 'circle_id=eq.' + A.CIRCLE.id }, refresh)
        .subscribe(status => { if (status === 'SUBSCRIBED') refresh(); });
      refresh();
    } else if (!staff() && channel) {
      P.sb().removeChannel(channel);
      channel = null;
      rows = [];
    }
  });
  V.reportInbox = () => !staff() ? [] : rows.map(r => ({
    kind: 'report', who: r.reporter, t: new Date(r.created_at).toISOString(), ic: 'flag', text: reasons()[r.reason],
    line: () => {
      const name = `<bdi>${U.esc(D.name(r.reporter))}</bdi>`;
      const what = { notes: L('ملاحظة', 'a note', 'ملاحظة'), msgs: L('رسالة', 'a message', 'رسالة'), pics: L('صورة', 'a picture', 'صورة'), member: L('عضو', 'a member', 'عضو') }[r.kind];
      return L(`بلاغ من ${name} عن ${what}`, `Report from ${name} about ${what}`, `بلاغ من ${name} عن ${what}`);
    },
    go: () => {
      if (!staff()) return;
      if (r.kind === 'member' && S.members.has(r.item)) return V.memberMenu(r.item);
      if (r.kind === 'notes' && S.notes.has(r.item)) return V.openNote(r.item);
      if (r.kind === 'msgs' && S.msgs.some(m => m.id === r.item)) return V.openMajlis(null, null, r.item);
      if (r.kind === 'pics' && S.pics.has(r.item)) return A.Pics.view([S.pics.get(r.item)]);
      U.toast(L('مش موجود دلوقتي', 'No longer available', 'لم يعد متاحًا'));
    },
  }));
})();
