import { useCallback, useEffect, useState } from 'react';
import { db } from './supabase.js';

const present = new URLSearchParams(location.search).get('view') === 'present';
const sum = list => list.reduce((a, s) => a + s.points, 0);

export default function App() {
  const [data, setData] = useState(null);
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [updated, setUpdated] = useState('');

  const load = useCallback(async () => {
    const g = await db.from('games').select().order('id', { ascending: false }).limit(1).maybeSingle();
    if (g.error) return setLoadError(g.error.message);
    if (!g.data) {
      setLoadError('');
      setUpdated(new Date().toLocaleTimeString());
      return setData({ game: null, teams: [], scores: [] });
    }
    const [t, s] = await Promise.all([
      db.from('teams').select().eq('game_id', g.data.id).order('id'),
      db.from('scores').select().eq('game_id', g.data.id).order('id'),
    ]);
    if (t.error || s.error) return setLoadError((t.error || s.error).message);
    setData({ game: g.data, teams: t.data, scores: s.data });
    setLoadError('');
    setUpdated(new Date().toLocaleTimeString());
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 3000); // keeps the projector screen current
    const { data: auth } = db.auth.onAuthStateChange((_, session) => setUser(session?.user ?? null));
    return () => { clearInterval(timer); auth.subscription.unsubscribe(); };
  }, [load]);

  async function refresh() {
    setBusy(true);
    await load();
    setBusy(false);
  }

  async function run(query) {
    const { error } = await query;
    await load();
    setError(error ? error.message : '');
    return !error;
  }

  if (!data) return <main><p>{loadError || 'Loading…'}</p></main>;
  const { game, teams, scores } = data;
  const canEdit = user && !present;
  const done = game?.status === 'done';
  const contenders = game?.tiebreak_ids ? teams.filter(t => game.tiebreak_ids.includes(t.id)) : teams;
  const rows = teams.map(t => {
    const own = scores.filter(s => s.team_id === t.id);
    return { ...t, total: sum(own), now: sum(own.filter(s => s.round === game.round)), own };
  });
  const inPlay = rows.filter(r => contenders.some(c => c.id === r.id));
  const best = Math.max(...inPlay.map(r => r.total));
  const top = inPlay.filter(r => r.total === best);
  const update = changes => run(db.from('games').update(changes).eq('id', game.id));
  const newGame = () => {
    if (game && !confirm('Start a new game? The previous teams and scores will be deleted.')) return;
    // deleting a game also deletes its teams and scores (on delete cascade)
    run(db.from('games').delete().gt('id', 0).then(r => (r.error ? r : db.from('games').insert({}))));
  };

  return (
    <main className={present ? 'present' : ''}>
      <header>
        <h1>{!game ? 'Team scoreboard' : done ? 'Final result' : `${game.tiebreak_ids ? 'Tie breaker, round' : 'Round'} ${game.round}`}</h1>
        {!present && <a href="?view=present" target="_blank" rel="noreferrer">Open projector view</a>}
      </header>
      <div className="row">
        <button className="plain" onClick={refresh} disabled={busy}>{busy ? 'Refreshing…' : 'Refresh teams and scores'}</button>
        <small>Last updated {updated}</small>
      </div>
      {(error || loadError) && <p role="alert">{error || loadError}</p>}
      {!present && !user && <Login onError={setError} />}
      {!game && (canEdit ? <button onClick={newGame}>Start game</button> : <p>No game has started yet.</p>)}

      {done && top.length > 0 && (
        <p className="result">{top.length === 1
          ? `${top[0].name} wins with ${best} points!`
          : `It’s a tie at ${best} points: ${top.map(t => t.name).join(', ')}`}</p>
      )}
      {done && canEdit && top.length > 1 && !game.tie_kept && (
        <div className="row">
          <button onClick={() => update({ status: 'playing', round: game.round + 1, tiebreak_ids: top.map(t => t.id) })}>Play tie breaker</button>
          <button onClick={() => update({ tie_kept: true })}>Keep as a tie</button>
        </div>
      )}

      {game && <Chart rows={rows} done={done} />}

      {canEdit && game && !done && (
        <>
          <AddTeam onAdd={name => run(db.from('teams').insert({ game_id: game.id, name }))} />
          {rows.map(r => (
            <div className="row team" key={r.id}>
              <strong>{r.name}</strong>
              {contenders.some(c => c.id === r.id) && (
                <ScoreForm onAdd={points => run(db.from('scores').insert({ game_id: game.id, team_id: r.id, round: game.round, points }))} />
              )}
              <button className="plain" onClick={() => {
                const name = prompt('New team name', r.name)?.trim();
                if (name) run(db.from('teams').update({ name }).eq('id', r.id));
              }}>Rename</button>
              <button className="plain" onClick={() => confirm(`Remove ${r.name} and its scores?`) && run(db.from('teams').delete().eq('id', r.id))}>Remove</button>
            </div>
          ))}
          <div className="row">
            <button onClick={() => confirm('Start the next round?') && update({ round: game.round + 1 })}>Next round</button>
            <button disabled={teams.length < 2} onClick={() => confirm('End the game?') && update({ status: 'done', tie_kept: false })}>End game</button>
          </div>
        </>
      )}

      {canEdit && done && (
        <div className="row">
          <button onClick={() => update({ status: 'playing', tiebreak_ids: null, tie_kept: false })}>Back to fix scores</button>
          <button onClick={newGame}>New game</button>
        </div>
      )}

      {!present && scores.length > 0 && (
        <section>
          <h2>Score history</h2>
          {[...scores].reverse().map(s => (
            <div className="row team" key={s.id}>
              <span>Round {s.round}: <strong>{teams.find(t => t.id === s.team_id)?.name}</strong> {s.points}</span>
              {canEdit && !done && (
                <>
                  <button className="plain" onClick={() => {
                    const points = Number(prompt('Correct points', s.points));
                    if (Number.isInteger(points) && points) run(db.from('scores').update({ points }).eq('id', s.id));
                  }}>Edit</button>
                  <button className="plain" onClick={() => confirm('Delete this entry?') && run(db.from('scores').delete().eq('id', s.id))}>Delete</button>
                </>
              )}
            </div>
          ))}
        </section>
      )}
      {canEdit && <button className="plain" onClick={() => db.auth.signOut()}>Sign out</button>}
    </main>
  );
}

function Chart({ rows, done }) {
  const value = r => (done ? r.total : r.now);
  const max = Math.max(1, ...rows.map(value));
  return (
    <div className="chart">
      {rows.map(r => (
        <div className="col" key={r.id}>
          <b>{value(r)}</b>
          <div className="plot"><div className="bar" style={{ height: `${(Math.max(0, value(r)) / max) * 100}%` }} /></div>
          <span>{r.name}</span>
          {!done && <small>Total {r.total}</small>}
        </div>
      ))}
    </div>
  );
}

function AddTeam({ onAdd }) {
  const [name, setName] = useState('');
  return (
    <form className="row" onSubmit={async e => { e.preventDefault(); if (name.trim() && await onAdd(name.trim())) setName(''); }}>
      <input value={name} maxLength={30} placeholder="Team name" aria-label="Team name" onChange={e => setName(e.target.value)} />
      <button>Add team</button>
    </form>
  );
}

function ScoreForm({ onAdd }) {
  const [value, setValue] = useState('');
  return (
    <form className="row" onSubmit={async e => {
      e.preventDefault();
      const n = Number(value);
      if (Number.isInteger(n) && n && await onAdd(n)) setValue('');
    }}>
      <input type="number" value={value} placeholder="Points" aria-label="Points" onChange={e => setValue(e.target.value)} />
      <button>Add points</button>
    </form>
  );
}

function Login({ onError }) {
  async function submit(e) {
    e.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(e.target));
    const { error } = await db.auth.signInWithPassword({ email, password });
    onError(error ? error.message : '');
  }
  return (
    <form className="row" onSubmit={submit}>
      <input name="email" type="email" placeholder="Scorekeeper email" required />
      <input name="password" type="password" placeholder="Password" required />
      <button>Sign in</button>
    </form>
  );
}
