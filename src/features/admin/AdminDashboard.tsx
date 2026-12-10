import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import "./admin.css";

type StudentRow = { userId: string; email: string | null; attemptCount: number; evaluatedCount: number; bestScore: number | null; lastActive: string | null };
type AdminData = { totalStudents: number; totalAttempts: number; evaluatedAttempts: number; students: StudentRow[] };

export function AdminDashboard({ db }: { db: SupabaseClient }) {
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data: result, error: requestError } = await db.rpc("get_admin_dashboard");
    if (requestError) {
      setError(requestError.message);
      setData(null);
    } else {
      setData(result as AdminData);
    }
    setLoading(false);
  }, [db]);

  useEffect(() => { void load(); }, [load]);

  return <div className="wrap admin-page">
    <p className="eyebrow">NEET.PRACTICE · ADMINISTRATION</p>
    <h1>Platform overview</h1>
    <p className="muted">Student registrations and cloud-backed practice activity.</p>
    {error && <div className="notice" role="alert">{error}</div>}
    {loading ? <div className="admin-empty">Loading secure platform metrics…</div> : data && <>
      <section className="admin-stat-grid">
        <article><span>Registered students</span><strong>{data.totalStudents}</strong></article>
        <article><span>Cloud attempts</span><strong>{data.totalAttempts}</strong></article>
        <article><span>Evaluated attempts</span><strong>{data.evaluatedAttempts}</strong></article>
      </section>
      <section className="admin-students">
        <div className="admin-section-head"><div><h2>Students</h2><p className="muted">Account-level activity from authenticated student records.</p></div><button type="button" onClick={() => void load()}>Refresh</button></div>
        {data.students.length === 0 ? <div className="admin-empty">No student accounts found.</div> : <div className="admin-table-wrap"><table>
          <thead><tr><th>Student account</th><th>Attempts</th><th>Evaluated</th><th>Best score</th><th>Last activity</th></tr></thead>
          <tbody>{data.students.map(student => <tr key={student.userId}>
            <td><strong>{student.email || "Email unavailable"}</strong><small>{student.userId}</small></td>
            <td>{student.attemptCount}</td><td>{student.evaluatedCount}</td>
            <td>{student.bestScore === null ? "—" : `${student.bestScore} / 720`}</td>
            <td>{student.lastActive ? new Date(student.lastActive).toLocaleString() : "No attempts"}</td>
          </tr>)}</tbody>
        </table></div>}
      </section>
    </>}
  </div>;
}
