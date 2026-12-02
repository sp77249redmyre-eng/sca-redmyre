
import { initLayout } from '/js/layout.js';
import { syncGuidePermissions } from '/js/guide-permissions.js?v=20261202-panel-guard-v1';
const ctx = await initLayout();
if (!ctx) throw new Error('Layout init failed');
await syncGuidePermissions(ctx.supabase, ctx.role);

async function updateCommitteeVotingGuide(supabase) {
  const setText = (selector, value) => {
    const element = document.querySelector(selector);
    if (element) element.textContent = value;
  };

  const showUnavailable = () => {
    setText('[data-guide-vote-remaining]', 'Committee roster unavailable');
    setText('[data-guide-committee-basis]', 'The current Committee roster could not be loaded. Please check the live Quote Approvals page for the current voting rules.');
    ['approve', 'decline', 'hold'].forEach(type => {
      setText('[data-guide-vote-needed="' + type + '"]', '—');
      setText('[data-guide-rule-threshold="' + type + '"]', '—');
    });
    setText('[data-guide-no-majority-count]', '—');
    setText('[data-guide-no-majority-description]', 'The total Committee size is unavailable.');
    setText('[data-guide-same-vendor-rule]', 'The vendor approval threshold is unavailable. Please check the live Quote Approvals page.');
    const roster = document.querySelector('[data-guide-committee-roster]');
    if (roster) roster.replaceChildren();
  };

  try {
    // Match the live Quote Approvals roster: only Committee profiles with an email are counted.
    const { count, error } = await supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'committee')
      .not('email', 'is', null)
      .neq('email', '');

    if (error) throw error;
    const total = Number(count);
    if (!Number.isInteger(total) || total < 1) throw new Error('No active Committee members were returned.');

    // Keep these formulas identical to getVotingRules() in js/quotes.js.
    const approve = Math.floor(total / 2) + 1;
    const decline = Math.floor(total / 2) + 1;
    const hold = Math.ceil(total / 2);

    setText('[data-guide-vote-remaining]', total + ' of ' + total + ' members still to vote');
    setText('[data-guide-vote-needed="approve"]', '0 of ' + approve + ' needed');
    setText('[data-guide-vote-needed="decline"]', '0 of ' + decline + ' needed');
    setText('[data-guide-vote-needed="hold"]', '0 of ' + hold + ' needed');

    setText('[data-guide-committee-basis]', 'The voting rules are based on a ' + total + '-member committee.');
    setText('[data-guide-rule-threshold="approve"]', approve + '+');
    setText('[data-guide-rule-threshold="decline"]', decline + '+');
    setText('[data-guide-rule-threshold="hold"]', hold + '+');
    setText('[data-guide-no-majority-count]', String(total));
    setText('[data-guide-no-majority-description]',
      'If all ' + total + ' members vote and no result threshold is reached, the project goes On Hold.');
    setText('[data-guide-same-vendor-rule]',
      approve + ' Approve vote' + (approve === 1 ? '' : 's') +
      ' must be for the same contractor to approve that vendor. If two or more vendors tie for the highest number of Approve votes, the result is On Hold for reconsideration.');

    const roster = document.querySelector('[data-guide-committee-roster]');
    if (roster) {
      roster.replaceChildren();
      for (let index = 1; index <= total; index++) {
        const row = document.createElement('div');
        row.className = 'qg-person';
        const name = document.createElement('span');
        name.textContent = 'Committee Member ' + index;
        const status = document.createElement('b');
        status.className = 'pending';
        status.textContent = 'Pending';
        row.append(name, status);
        roster.appendChild(row);
      }
    }
  } catch (error) {
    console.error('[committee-guide] Failed to load current voting thresholds:', error);
    showUnavailable();
  }
}

await updateCommitteeVotingGuide(ctx.supabase);
document.body.dataset.guideRole = ctx.role;
document.dispatchEvent(new Event('bms-guide-role-ready'));
document.getElementById('sidebarPlaceholder')?.setAttribute('translate','no');
document.getElementById('topbarPlaceholder')?.setAttribute('translate','no');
document.getElementById('sidebarPlaceholder')?.classList.add('notranslate');
document.getElementById('topbarPlaceholder')?.classList.add('notranslate');
