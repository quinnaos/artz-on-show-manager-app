import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { HUBS } from '@/lib/data/hubs';
import { inviteManager, removeInvite, updateManagerHubs, updateManagerName, removeManager, addWorkshop, removeWorkshop } from './actions';
import RefreshOnMount from '@/components/RefreshOnMount';
import AdminHeader from '@/components/AdminHeader';

function formatDate(d: Date) {
  return d.toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' });
}

const inputStyle = {
  padding: '12px 14px',
  borderRadius: 'var(--radius-sm)',
  border: 'none',
  background: '#fff',
  boxShadow: 'var(--shadow-card)',
  font: "400 14px/1 var(--font-sans)",
};

const cardStyle = {
  background: 'var(--glass-bg)',
  backdropFilter: 'var(--glass-blur)',
  WebkitBackdropFilter: 'var(--glass-blur)',
  border: 'var(--glass-border)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-glass)',
};

const RECENT_WORKSHOPS_LIMIT = 20;

export default async function AdminPage(props: PageProps<'/admin'>) {
  const profile = await getProfile();
  if (!profile) redirect('/pending');
  if (profile.role !== 'owner') redirect('/hubs');

  const showAllWorkshops = (await props.searchParams).all === '1';

  const supabase = await createClient();
  // Workshop rows are never deleted (only their ticks/points/sign-offs are,
  // after 4 weeks) - so this list only ever grows over the life of the
  // business. Cap it to the most recent ones by default; every old workshop
  // is still reachable via "Show all workshops" below.
  let workshopsQuery = supabase.from('workshops').select('id, hub_id, start_date, label').order('start_date', { ascending: false });
  if (!showAllWorkshops) workshopsQuery = workshopsQuery.limit(RECENT_WORKSHOPS_LIMIT + 1);

  const [{ data: profiles }, { data: managerHubs }, { data: invites }, { data: workshopRows }] = await Promise.all([
    supabase.from('profiles').select('id, name, email, role').order('created_at'),
    supabase.from('manager_hubs').select('profile_id, hub_id'),
    supabase.from('invited_emails').select('email, name, role, hub_ids').order('created_at'),
    workshopsQuery,
  ]);

  const hasMoreWorkshops = !showAllWorkshops && (workshopRows ?? []).length > RECENT_WORKSHOPS_LIMIT;
  const workshops = hasMoreWorkshops ? (workshopRows ?? []).slice(0, RECENT_WORKSHOPS_LIMIT) : workshopRows;

  const hubsFor = (profileId: string) => (managerHubs ?? []).filter((h) => h.profile_id === profileId).map((h) => h.hub_id);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--gradient-hero)' }}>
      <RefreshOnMount />
      <AdminHeader kicker="Admin" title="Managers & Access" backHref="/hubs" backLabel="Back to hubs" />

      <div style={{ maxWidth: 640, margin: '0 auto', padding: '24px 20px 60px' }}>
        <section>
          <div className="section-label">Invite a Manager</div>
          <form action={inviteManager} style={{ marginTop: 12, ...cardStyle, padding: 18 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input name="name" type="text" placeholder="Name, e.g. Sara" style={{ ...inputStyle, flex: '1 1 160px' }} />
              <input name="email" type="email" required placeholder="manager@artzonshow.co.nz" style={{ ...inputStyle, flex: '2 1 220px' }} />
            </div>
            <div style={{ marginTop: 12, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ font: "400 13.5px/1 var(--font-sans)" }}>
                <input type="radio" name="role" value="manager" defaultChecked /> Manager
              </label>
              <label style={{ font: "400 13.5px/1 var(--font-sans)" }}>
                <input type="radio" name="role" value="owner" /> Owner (full access)
              </label>
            </div>
            <div style={{ marginTop: 12, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              {HUBS.map((h) => (
                <label key={h.id} style={{ font: "400 13.5px/1 var(--font-sans)" }}>
                  <input type="checkbox" name={`hub_${h.id}`} /> {h.name}
                </label>
              ))}
            </div>
            <button
              type="submit"
              style={{ marginTop: 14, padding: '11px 20px', borderRadius: 999, background: 'var(--accent)', color: '#fff', font: "500 13.5px/1 var(--font-sans)" }}
            >
              Send invite
            </button>
            <div style={{ marginTop: 8, font: "400 12px/1.5 var(--font-sans)", color: 'var(--ink-faint)' }}>
              They&rsquo;ll gain access the moment they sign in with this email — no separate email is sent by this screen; ask them to visit the app and request a sign-in link.
            </div>
          </form>
        </section>

        {invites && invites.length > 0 && (
          <section style={{ marginTop: 28 }}>
            <div className="section-label">Pending Invites</div>
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {invites.map((inv) => (
                <div key={inv.email} style={{ ...cardStyle, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ font: "500 14px/1.3 var(--font-sans)" }}>{inv.name || inv.email}</div>
                    <div style={{ marginTop: 2, font: "400 12.5px/1.4 var(--font-sans)", color: 'var(--ink-muted)' }}>
                      {inv.name ? `${inv.email} · ` : ''}
                      {inv.role === 'owner' ? 'Owner' : (inv.hub_ids ?? []).map((id: string) => HUBS.find((h) => h.id === id)?.name ?? id).join(', ') || 'No hubs yet'}
                    </div>
                  </div>
                  <form action={removeInvite.bind(null, inv.email)}>
                    <button type="submit" style={{ font: "500 12.5px/1 var(--font-sans)", color: '#9B1C1C' }}>
                      Cancel
                    </button>
                  </form>
                </div>
              ))}
            </div>
          </section>
        )}

        <section style={{ marginTop: 28 }}>
          <div className="section-label">Workshops</div>
          <form action={addWorkshop} style={{ marginTop: 12, ...cardStyle, padding: 18 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <select name="hub_id" required defaultValue="" style={{ ...inputStyle, flex: '1 1 160px' }}>
                <option value="" disabled>
                  Choose a hub
                </option>
                {HUBS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
              <input name="start_date" type="date" required style={{ ...inputStyle, flex: '1 1 160px' }} />
              <input name="label" type="text" placeholder="Label, e.g. January 2027 Holidays" style={{ ...inputStyle, flex: '2 1 220px' }} />
            </div>
            <button
              type="submit"
              style={{ marginTop: 14, padding: '11px 20px', borderRadius: 999, background: 'var(--accent)', color: '#fff', font: "500 13.5px/1 var(--font-sans)" }}
            >
              Add Workshop
            </button>
            <div style={{ marginTop: 8, font: "400 12px/1.5 var(--font-sans)", color: 'var(--ink-faint)' }}>
              The date is that hub&rsquo;s Day 1 (Monday) — Days 2&ndash;5 follow as the next four days automatically. Whichever workshop
              covers today&rsquo;s date is what that hub opens to; the D1&ndash;D5 pills can still override it on the day. Each
              workshop&rsquo;s ticks and points are kept separate, so running &ldquo;Day 3&rdquo; again later starts blank rather than
              showing what was ticked last time. Detailed records (ticks, points, sign-offs) are automatically deleted 4 weeks after a
              workshop&rsquo;s Day 5 — use <strong>View</strong> below while they&rsquo;re still there if you need to check anything.
            </div>
          </form>

          {workshops && workshops.length > 0 && (
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {workshops.map((w) => {
                const hub = HUBS.find((h) => h.id === w.hub_id);
                const start = new Date(`${w.start_date}T00:00:00`);
                const end = new Date(start);
                end.setDate(end.getDate() + 4);
                return (
                  <div key={w.id} style={{ ...cardStyle, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ font: "500 14px/1.3 var(--font-sans)" }}>
                        {hub?.name ?? w.hub_id}
                        {w.label ? ` — ${w.label}` : ''}
                      </div>
                      <div style={{ marginTop: 2, font: "400 12.5px/1.4 var(--font-sans)", color: 'var(--ink-muted)' }}>
                        {formatDate(start)} &ndash; {formatDate(end)}
                      </div>
                    </div>
                    <Link href={`/admin/workshops/${w.id}`} style={{ font: "500 12.5px/1 var(--font-sans)", color: 'var(--accent)' }}>
                      View
                    </Link>
                    <form action={removeWorkshop.bind(null, w.id)}>
                      <button type="submit" style={{ font: "500 12.5px/1 var(--font-sans)", color: '#9B1C1C' }}>
                        Remove
                      </button>
                    </form>
                  </div>
                );
              })}
            </div>
          )}

          {(hasMoreWorkshops || showAllWorkshops) && (
            <div style={{ marginTop: 10 }}>
              <Link href={showAllWorkshops ? '/admin' : '/admin?all=1'} style={{ font: "500 12.5px/1 var(--font-sans)", color: 'var(--accent)' }}>
                {showAllWorkshops ? `Show recent workshops only` : `Show all workshops`}
              </Link>
            </div>
          )}
        </section>

        <section style={{ marginTop: 28 }}>
          <div className="section-label">Current Access</div>
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(profiles ?? []).map((p) => (
              <div key={p.id} style={{ ...cardStyle, padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <div>
                    <div style={{ font: "500 15px/1.3 var(--font-sans)" }}>
                      {p.name || p.email} {p.id === profile.id && <span style={{ color: 'var(--ink-faint)' }}>(you)</span>}
                    </div>
                    <div style={{ marginTop: 2, font: "400 12.5px/1.4 var(--font-sans)", color: 'var(--ink-muted)' }}>
                      {p.email} &middot; {p.role === 'owner' ? 'Owner' : 'Manager'}
                    </div>
                  </div>
                  {p.id !== profile.id && (
                    <form action={removeManager.bind(null, p.id)}>
                      <button type="submit" style={{ font: "500 12.5px/1 var(--font-sans)", color: '#9B1C1C' }}>
                        Remove access
                      </button>
                    </form>
                  )}
                </div>
                <form action={updateManagerName.bind(null, p.id)} style={{ marginTop: 12, display: 'flex', gap: 8 }}>
                  <input
                    name="name"
                    type="text"
                    defaultValue={p.name ?? ''}
                    placeholder="Name, e.g. Sara"
                    style={{ ...inputStyle, flex: 1, padding: '9px 12px' }}
                  />
                  <button type="submit" style={{ font: "500 12.5px/1 var(--font-sans)", color: 'var(--accent)' }}>
                    Save
                  </button>
                </form>
                {p.role !== 'owner' && (
                  <form action={updateManagerHubs.bind(null, p.id)} style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                    {HUBS.map((h) => (
                      <label key={h.id} style={{ font: "400 13px/1 var(--font-sans)" }}>
                        <input type="checkbox" name={`hub_${h.id}`} defaultChecked={hubsFor(p.id).includes(h.id)} /> {h.name}
                      </label>
                    ))}
                    <button type="submit" style={{ font: "500 12.5px/1 var(--font-sans)", color: 'var(--accent)' }}>
                      Save
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
