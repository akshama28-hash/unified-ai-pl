import { FormEvent, useEffect, useState } from "react";
import type React from "react";
import { DatabaseZap, Edit2, Play, Plus, Save, ShieldCheck, Trash2, Users, X } from "lucide-react";
import { api } from "../services/api";
import type { Role, Source, SyncJob, User } from "../types/api";

export function AdminPage() {
  const [tab, setTab] = useState<"overview" | "users" | "sources" | "audit">("overview");
  return (
    <div className="h-screen overflow-y-auto">
      <header className="border-b border-line bg-white px-6 py-4">
        <h1 className="text-lg font-semibold">Admin Console</h1>
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            ["overview", "Overview"],
            ["users", "Users & Roles"],
            ["sources", "Sources & Sync"],
            ["audit", "Audit Logs"]
          ].map(([id, label]) => (
            <button key={id} onClick={() => setTab(id as typeof tab)} className={`rounded border px-3 py-2 text-sm ${tab === id ? "border-brand bg-teal-50 text-brand" : "border-line bg-white hover:bg-slate-50"}`}>{label}</button>
          ))}
        </div>
      </header>
      <div className="p-6">
        {tab === "overview" && <Overview />}
        {tab === "users" && <UsersRoles />}
        {tab === "sources" && <SourcesSync />}
        {tab === "audit" && <Audit />}
      </div>
    </div>
  );
}

function Overview() {
  const [usage, setUsage] = useState<{ total_tokens: number; request_count: number; total_prompt_tokens: number; total_completion_tokens: number }>();
  const [jobs, setJobs] = useState<SyncJob[]>([]);
  useEffect(() => {
    api.usage().then((r) => setUsage(r.data));
    api.syncJobs().then((r) => setJobs(r.data.items));
  }, []);
  return (
    <div className="grid gap-4 lg:grid-cols-4">
      <Metric icon={<ShieldCheck size={20} />} label="Requests" value={usage?.request_count ?? 0} />
      <Metric icon={<DatabaseZap size={20} />} label="Total tokens" value={usage?.total_tokens ?? 0} />
      <Metric icon={<Users size={20} />} label="Prompt tokens" value={usage?.total_prompt_tokens ?? 0} />
      <Metric icon={<DatabaseZap size={20} />} label="Completion tokens" value={usage?.total_completion_tokens ?? 0} />
      <div className="lg:col-span-4 rounded-lg border border-line bg-white p-4">
        <h2 className="font-semibold">Recent sync status</h2>
        <Table headers={["Status", "Documents", "Chunks", "Created"]} rows={jobs.map((job) => [job.status, job.documents_synced, job.chunks_indexed, new Date(job.created_at).toLocaleString()])} />
      </div>
    </div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4">
      <div className="mb-3 text-brand">{icon}</div>
      <div className="text-sm text-slate-600">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value.toLocaleString()}</div>
    </div>
  );
}

function UsersRoles() {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [roleName, setRoleName] = useState("User");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDescription, setNewRoleDescription] = useState("");
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editUser, setEditUser] = useState({ full_name: "", role_name: "User", is_active: true });
  const [editRole, setEditRole] = useState({ name: "", description: "" });

  async function load() {
    const [userResult, roleResult] = await Promise.all([api.users(), api.roles()]);
    setUsers(userResult.data.items);
    setRoles(roleResult.data);
  }
  useEffect(() => { void load(); }, []);

  async function createUser(event: FormEvent) {
    event.preventDefault();
    await api.createUser({ email, full_name: fullName, password, role_names: [roleName] });
    setEmail(""); setFullName(""); setPassword("");
    await load();
  }

  async function createRole(event: FormEvent) {
    event.preventDefault();
    await api.createRole({ name: newRoleName, description: newRoleDescription || null });
    setNewRoleName("");
    setNewRoleDescription("");
    await load();
  }

  function startEditUser(user: User) {
    setEditingUserId(user.id);
    setEditUser({ full_name: user.full_name, role_name: user.roles[0]?.name ?? "User", is_active: user.is_active });
  }

  async function saveUser(userId: string) {
    await api.updateUser(userId, { full_name: editUser.full_name, is_active: editUser.is_active, role_names: [editUser.role_name] });
    setEditingUserId(null);
    await load();
  }

  async function removeUser(userId: string) {
    await api.deleteUser(userId);
    await load();
  }

  function startEditRole(role: Role) {
    setEditingRoleId(role.id);
    setEditRole({ name: role.name, description: role.description ?? "" });
  }

  async function saveRole(roleId: string) {
    await api.updateRole(roleId, { name: editRole.name, description: editRole.description || null });
    setEditingRoleId(null);
    await load();
  }

  async function removeRole(roleId: string) {
    await api.deleteRole(roleId);
    await load();
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-2">
        <form onSubmit={createUser} className="rounded-lg border border-line bg-white p-4">
          <h2 className="mb-4 font-semibold">Create user</h2>
          <Field label="Email" value={email} onChange={setEmail} />
          <Field label="Full name" value={fullName} onChange={setFullName} />
          <Field label="Password" value={password} onChange={setPassword} type="password" />
          <label className="mt-3 block text-sm font-medium">Role</label>
          <select value={roleName} onChange={(event) => setRoleName(event.target.value)} className="mt-1 w-full rounded border border-line px-3 py-2">
            {roles.map((role) => <option key={role.id}>{role.name}</option>)}
          </select>
          <button className="mt-4 flex items-center gap-2 rounded bg-brand px-3 py-2 text-sm font-medium text-white"><Plus size={16} /> Create user</button>
        </form>
        <form onSubmit={createRole} className="rounded-lg border border-line bg-white p-4">
          <h2 className="mb-4 font-semibold">Create role</h2>
          <Field label="Role name" value={newRoleName} onChange={setNewRoleName} />
          <Field label="Description" value={newRoleDescription} onChange={setNewRoleDescription} />
          <button className="mt-4 flex items-center gap-2 rounded bg-brand px-3 py-2 text-sm font-medium text-white"><Plus size={16} /> Create role</button>
        </form>
      </div>
      <div className="rounded-lg border border-line bg-white p-4">
        <h2 className="font-semibold">Users</h2>
        <Table
          headers={["Name", "Email", "Role", "Active", "Actions"]}
          rows={users.map((user) => {
            const isEditing = editingUserId === user.id;
            return [
              isEditing ? <input value={editUser.full_name} onChange={(event) => setEditUser({ ...editUser, full_name: event.target.value })} className="w-full rounded border border-line px-2 py-1" /> : user.full_name,
              user.email,
              isEditing ? (
                <select value={editUser.role_name} onChange={(event) => setEditUser({ ...editUser, role_name: event.target.value })} className="rounded border border-line px-2 py-1">
                  {roles.map((role) => <option key={role.id}>{role.name}</option>)}
                </select>
              ) : user.roles.map((r) => r.name).join(", "),
              isEditing ? (
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={editUser.is_active} onChange={(event) => setEditUser({ ...editUser, is_active: event.target.checked })} /> Active</label>
              ) : user.is_active ? "Yes" : "No",
              <div key={user.id} className="flex gap-2">
                {isEditing ? (
                  <>
                    <button title="Save user" onClick={() => saveUser(user.id)} className="rounded border border-line p-2 hover:bg-slate-50"><Save size={15} /></button>
                    <button title="Cancel" onClick={() => setEditingUserId(null)} className="rounded border border-line p-2 hover:bg-slate-50"><X size={15} /></button>
                  </>
                ) : (
                  <>
                    <button title="Edit user" onClick={() => startEditUser(user)} className="rounded border border-line p-2 hover:bg-slate-50"><Edit2 size={15} /></button>
                    <button title="Remove user" onClick={() => removeUser(user.id)} className="rounded border border-line p-2 text-red-600 hover:bg-red-50"><Trash2 size={15} /></button>
                  </>
                )}
              </div>
            ];
          })}
        />
      </div>
      <div className="rounded-lg border border-line bg-white p-4">
        <h2 className="font-semibold">Roles</h2>
        <Table
          headers={["Role", "Description", "Actions"]}
          rows={roles.map((role) => {
            const isEditing = editingRoleId === role.id;
            return [
              isEditing ? <input value={editRole.name} onChange={(event) => setEditRole({ ...editRole, name: event.target.value })} className="w-full rounded border border-line px-2 py-1" /> : role.name,
              isEditing ? <input value={editRole.description} onChange={(event) => setEditRole({ ...editRole, description: event.target.value })} className="w-full rounded border border-line px-2 py-1" /> : role.description ?? "",
              <div key={role.id} className="flex gap-2">
                {isEditing ? (
                  <>
                    <button title="Save role" onClick={() => saveRole(role.id)} className="rounded border border-line p-2 hover:bg-slate-50"><Save size={15} /></button>
                    <button title="Cancel" onClick={() => setEditingRoleId(null)} className="rounded border border-line p-2 hover:bg-slate-50"><X size={15} /></button>
                  </>
                ) : (
                  <>
                    <button title="Edit role" onClick={() => startEditRole(role)} className="rounded border border-line p-2 hover:bg-slate-50"><Edit2 size={15} /></button>
                    <button title="Remove role" onClick={() => removeRole(role.id)} className="rounded border border-line p-2 text-red-600 hover:bg-red-50"><Trash2 size={15} /></button>
                  </>
                )}
              </div>
            ];
          })}
        />
      </div>
    </div>
  );
}

function SourcesSync() {
  const [sources, setSources] = useState<Source[]>([]);
  const [jobs, setJobs] = useState<SyncJob[]>([]);
  const [type, setType] = useState<"confluence" | "jira">("confluence");
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [mcpUrl, setMcpUrl] = useState("");

  async function load() {
    const [sourceResult, jobResult] = await Promise.all([api.sources(), api.syncJobs()]);
    setSources(sourceResult.data.items);
    setJobs(jobResult.data.items);
  }
  useEffect(() => { void load(); }, []);

  async function createSource(event: FormEvent) {
    event.preventDefault();
    await api.createSource({ type, name, base_url: baseUrl, mcp_server_url: mcpUrl, config: { sync_limit: 50 }, is_enabled: true });
    setName(""); setBaseUrl(""); setMcpUrl("");
    await load();
  }

  async function sync(sourceId: string) {
    await api.syncSource(sourceId);
    await load();
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
      <form onSubmit={createSource} className="rounded-lg border border-line bg-white p-4">
        <h2 className="mb-4 font-semibold">MCP source configuration</h2>
        <label className="block text-sm font-medium">Type</label>
        <select value={type} onChange={(event) => setType(event.target.value as "confluence" | "jira")} className="mt-1 w-full rounded border border-line px-3 py-2">
          <option value="confluence">Confluence</option>
          <option value="jira">Jira</option>
        </select>
        <Field label="Name" value={name} onChange={setName} />
        <Field label="Base URL" value={baseUrl} onChange={setBaseUrl} />
        <Field label="MCP server URL" value={mcpUrl} onChange={setMcpUrl} />
        <button className="mt-4 flex items-center gap-2 rounded bg-brand px-3 py-2 text-sm font-medium text-white"><Plus size={16} /> Save source</button>
      </form>
      <div className="space-y-5">
        <div className="rounded-lg border border-line bg-white p-4">
          <h2 className="font-semibold">Sources</h2>
          <Table headers={["Name", "Type", "MCP URL", "Sync"]} rows={sources.map((source) => [source.name, source.type, source.mcp_server_url, <button key={source.id} onClick={() => sync(source.id)} className="rounded border border-line p-2 hover:bg-slate-50" title="Sync"><Play size={15} /></button>])} />
        </div>
        <div className="rounded-lg border border-line bg-white p-4">
          <h2 className="font-semibold">Sync jobs</h2>
          <Table headers={["Status", "Documents", "Chunks", "Error"]} rows={jobs.map((job) => [job.status, job.documents_synced, job.chunks_indexed, job.error_message ?? ""])} />
        </div>
      </div>
    </div>
  );
}

function Audit() {
  const [logs, setLogs] = useState<{ id: string; action: string; resource_type: string; created_at: string }[]>([]);
  useEffect(() => { api.auditLogs().then((r) => setLogs(r.data.items)); }, []);
  return <div className="rounded-lg border border-line bg-white p-4"><h2 className="font-semibold">Audit logs</h2><Table headers={["Action", "Resource", "Created"]} rows={logs.map((log) => [log.action, log.resource_type, new Date(log.created_at).toLocaleString()])} /></div>;
}

function Field({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (value: string) => void; type?: string }) {
  return (
    <>
      <label className="mt-3 block text-sm font-medium">{label}</label>
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 w-full rounded border border-line px-3 py-2 outline-none focus:border-brand" />
    </>
  );
}

function Table({ headers, rows }: { headers: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-xs uppercase text-slate-500">
          <tr>{headers.map((header) => <th key={header} className="px-3 py-2 font-medium">{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => <tr key={index} className="border-b border-slate-100 last:border-0">{row.map((cell, cellIndex) => <td key={cellIndex} className="px-3 py-2 align-top">{cell}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
