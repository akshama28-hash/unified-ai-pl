import { useEffect, useState } from "react";
import { Activity, DatabaseZap, Download, Edit2, MessageCircleHeart, Play, Plus, Save, ScrollText, Search, Server, ShieldCheck, Trash2, Users, X } from "lucide-react";
import { api } from "../services/api";

export function AdminPage() {
  const [tab, setTab] = useState("overview");
  const nav = [
    ["overview", "Dashboard", ShieldCheck],
    ["users", "Users & Roles", Users],
    ["feedback", "Feedback", MessageCircleHeart],
    ["mcp", "MCP Servers & Sync", Server],
    ["sources", "Source Config", DatabaseZap],
    ["audit", "Audit Logs", ScrollText]
  ];

  return (
    <div className="flex h-screen bg-slate-50 text-ink dark:bg-slate-950 dark:text-slate-100">
      <aside className="w-60 shrink-0 border-r border-line bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="px-3 py-3 text-sm font-semibold">Admin Module</div>
        <div className="space-y-1">
          {nav.map(([id, label, Icon]) => (
            <button key={id} onClick={() => setTab(id)} className={`flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm ${tab === id ? "bg-teal-50 text-brand dark:bg-teal-950" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto">
        <header className="border-b border-line bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-lg font-semibold">{nav.find(([id]) => id === tab)?.[1]}</h1>
        </header>
        <div className="p-6">
          {tab === "overview" && <Overview />}
          {tab === "users" && <UsersRoles />}
          {tab === "feedback" && <AdminFeedback />}
          {tab === "mcp" && <MCPServers />}
          {tab === "sources" && <SourcesSync />}
          {tab === "audit" && <Audit />}
        </div>
      </main>
    </div>
  );
}

function AdminFeedback() {
  const [items, setItems] = useState([]);
  const [rating, setRating] = useState("");
  const [search, setSearch] = useState("");
  const [total, setTotal] = useState(0);

  async function load() {
    const result = await api.adminFeedback({ rating, search, limit: 100 });
    setItems(result.data.items);
    setTotal(result.data.total);
  }

  useEffect(() => { void load(); }, []);

  return (
    <div className="space-y-5">
      <Panel title="Feedback filters">
        <div className="grid gap-3 md:grid-cols-[1fr_220px_auto] pt-5">
          <label className="relative">
            <Search className="absolute left-3 top-3 text-slate-400" size={16} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search user, comment, answer..." className="w-full rounded border border-line bg-white py-2 pl-9 pr-3 outline-none focus:border-brand dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <select value={rating} onChange={(event) => setRating(event.target.value)} className="rounded border border-line bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" aria-label="Feedback rating filter">
            <option value="">All feedback</option>
            <option value="helpful">Helpful</option>
            <option value="needs_improvement">Needs improvement</option>
          </select>
          <button onClick={load} className="rounded bg-brand px-4 py-2 text-sm font-medium text-white">Apply</button>
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{total} feedback records found.</p>
      </Panel>
      <Panel title="All user feedback">
        <Table headers={["User", "Rating", "Comment", "Answer excerpt", "Created"]} rows={items.map((item) => [
          item.user_email,
          <span key={item.id} className={`rounded px-2 py-1 text-xs font-medium ${item.rating > 0 ? "bg-teal-50 text-brand dark:bg-teal-950 dark:text-teal-200" : "bg-amber-50 text-accent dark:bg-amber-950 dark:text-amber-200"}`}>{item.rating > 0 ? "Helpful" : "Needs improvement"}</span>,
          item.comment ?? "",
          item.message_excerpt,
          new Date(item.created_at).toLocaleString()
        ])} />
      </Panel>
    </div>
  );
}

function Overview() {
  const [usage, setUsage] = useState();
  const [jobs, setJobs] = useState([]);
  useEffect(() => {
    api.usage().then((r) => setUsage(r.data));
    api.syncJobs().then((r) => setJobs(r.data.items));
  }, []);
  return (
    <div className="grid gap-4 lg:grid-cols-4">
      <Metric icon={<ShieldCheck size={20} />} label="Requests" value={usage?.request_count ?? 0} />
      <Metric icon={<Activity size={20} />} label="Total tokens" value={usage?.total_tokens ?? 0} />
      <Metric icon={<DatabaseZap size={20} />} label="Prompt tokens" value={usage?.total_prompt_tokens ?? 0} />
      <Metric icon={<DatabaseZap size={20} />} label="Completion tokens" value={usage?.total_completion_tokens ?? 0} />
      <Panel className="lg:col-span-4" title="Recent sync status">
        <Table headers={["Status", "Documents", "Chunks", "Created"]} rows={jobs.map((job) => [job.status, job.documents_synced, job.chunks_indexed, new Date(job.created_at).toLocaleString()])} />
      </Panel>
    </div>
  );
}

function UsersRoles() {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [roleName, setRoleName] = useState("User");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDescription, setNewRoleDescription] = useState("");
  const [editingUserId, setEditingUserId] = useState(null);
  const [editingRoleId, setEditingRoleId] = useState(null);
  const [editUser, setEditUser] = useState({ full_name: "", role_name: "User", is_active: true });
  const [editRole, setEditRole] = useState({ name: "", description: "" });

  async function load() {
    const [userResult, roleResult] = await Promise.all([api.users(), api.roles()]);
    setUsers(userResult.data.items);
    setRoles(roleResult.data);
  }
  useEffect(() => { void load(); }, []);

  async function createUser(event) {
    event.preventDefault();
    await api.createUser({ email, full_name: fullName, password, role_names: [roleName] });
    setEmail(""); setFullName(""); setPassword("");
    await load();
  }

  async function createRole(event) {
    event.preventDefault();
    await api.createRole({ name: newRoleName, description: newRoleDescription || null });
    setNewRoleName(""); setNewRoleDescription("");
    await load();
  }

  function startEditUser(user) {
    setEditingUserId(user.id);
    setEditUser({ full_name: user.full_name, role_name: user.roles[0]?.name ?? "User", is_active: user.is_active });
  }

  async function saveUser(userId) {
    await api.updateUser(userId, { full_name: editUser.full_name, is_active: editUser.is_active, role_names: [editUser.role_name] });
    setEditingUserId(null);
    await load();
  }

  async function startEditRole(role) {
    setEditingRoleId(role.id);
    setEditRole({ name: role.name, description: role.description ?? "" });
  }

  async function saveRole(roleId) {
    await api.updateRole(roleId, { name: editRole.name, description: editRole.description || null });
    setEditingRoleId(null);
    await load();
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Create user">
          <form onSubmit={createUser}>
            <Field label="Email" value={email} onChange={setEmail} />
            <Field label="Full name" value={fullName} onChange={setFullName} />
            <Field label="Password" value={password} onChange={setPassword} type="password" />
            <label className="mt-3 block text-sm font-medium">Role</label>
            <select value={roleName} onChange={(event) => setRoleName(event.target.value)} className="mt-1 w-full rounded border border-line bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950">
              {roles.map((role) => <option key={role.id}>{role.name}</option>)}
            </select>
            <button className="mt-4 flex items-center gap-2 rounded bg-brand px-3 py-2 text-sm font-medium text-white"><Plus size={16} /> Create user</button>
          </form>
        </Panel>
        <Panel title="Create role">
          <form onSubmit={createRole}>
            <Field label="Role name" value={newRoleName} onChange={setNewRoleName} />
            <Field label="Description" value={newRoleDescription} onChange={setNewRoleDescription} />
            <button className="mt-4 flex items-center gap-2 rounded bg-brand px-3 py-2 text-sm font-medium text-white"><Plus size={16} /> Create role</button>
          </form>
        </Panel>
      </div>
      <Panel title="Users">
        <Table headers={["Name", "Email", "Role", "Active", "Actions"]} rows={users.map((user) => {
          const isEditing = editingUserId === user.id;
          return [
            isEditing ? <input value={editUser.full_name} onChange={(event) => setEditUser({ ...editUser, full_name: event.target.value })} className="w-full rounded border border-line bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950" /> : user.full_name,
            user.email,
            isEditing ? <select value={editUser.role_name} onChange={(event) => setEditUser({ ...editUser, role_name: event.target.value })} className="rounded border border-line bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950">{roles.map((role) => <option key={role.id}>{role.name}</option>)}</select> : user.roles.map((r) => r.name).join(", "),
            isEditing ? <label className="inline-flex items-center gap-2"><input type="checkbox" checked={editUser.is_active} onChange={(event) => setEditUser({ ...editUser, is_active: event.target.checked })} /> Active</label> : user.is_active ? "Yes" : "No",
            <Actions key={user.id} editing={isEditing} onSave={() => saveUser(user.id)} onCancel={() => setEditingUserId(null)} onEdit={() => startEditUser(user)} onDelete={() => api.deleteUser(user.id).then(load)} />
          ];
        })} />
      </Panel>
      <Panel title="Roles">
        <Table headers={["Role", "Description", "Actions"]} rows={roles.map((role) => {
          const isEditing = editingRoleId === role.id;
          return [
            isEditing ? <input value={editRole.name} onChange={(event) => setEditRole({ ...editRole, name: event.target.value })} className="w-full rounded border border-line bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950" /> : role.name,
            isEditing ? <input value={editRole.description} onChange={(event) => setEditRole({ ...editRole, description: event.target.value })} className="w-full rounded border border-line bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950" /> : role.description ?? "",
            <Actions key={role.id} editing={isEditing} onSave={() => saveRole(role.id)} onCancel={() => setEditingRoleId(null)} onEdit={() => startEditRole(role)} onDelete={() => api.deleteRole(role.id).then(load)} />
          ];
        })} />
      </Panel>
    </div>
  );
}

function MCPServers() {
  const [sources, setSources] = useState([]);
  const [jobs, setJobs] = useState([]);
  async function load() {
    const [sourceResult, jobResult] = await Promise.all([api.sources(), api.syncJobs()]);
    setSources(sourceResult.data.items);
    setJobs(jobResult.data.items);
  }
  useEffect(() => { void load(); }, []);
  return (
    <div className="space-y-5">
      <Panel title="Connected Sources">
        <Table headers={["Name", "Type", "Base URL", "Credentials", "Enabled", "Last synced", "Action"]} rows={sources.map((source) => [
          source.name,
          source.type,
          source.base_url,
          source.credentials?.email ? (
            <span key={source.id} className="inline-flex items-center gap-1 rounded bg-teal-50 px-2 py-0.5 text-xs text-brand dark:bg-teal-950 dark:text-teal-200">
              ✓ {source.credentials.email}
              {source.credentials.project_key ? ` · ${source.credentials.project_key}` : ""}
              {source.credentials.space_key ? ` · ${source.credentials.space_key}` : ""}
            </span>
          ) : <span className="text-xs text-red-500">Not configured</span>,
          source.is_enabled ? "Yes" : "No",
          source.last_synced_at ? new Date(source.last_synced_at).toLocaleString() : "Never",
          <button key={source.id} onClick={() => api.syncSource(source.id).then(load)} className="rounded border border-line p-2 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800" title="Sync"><Play size={15} /></button>
        ])} />
      </Panel>
      <Panel title="Sync Status">
        <Table headers={["Status", "Source", "Documents", "Chunks", "Started", "Finished", "Error"]} rows={jobs.map((job) => [
          job.status,
          sources.find((source) => source.id === job.source_id)?.name ?? job.source_id ?? "",
          job.documents_synced,
          job.chunks_indexed,
          job.started_at ? new Date(job.started_at).toLocaleString() : "",
          job.finished_at ? new Date(job.finished_at).toLocaleString() : "",
          job.error_message ?? ""
        ])} />
      </Panel>
    </div>
  );
}

function SourcesSync() {
  const [sources, setSources] = useState([]);
  const [type, setType] = useState("confluence");
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [email, setEmail] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [projectKey, setProjectKey] = useState("");
  const [spaceKey, setSpaceKey] = useState("");
  const [editingSourceId, setEditingSourceId] = useState(null);
  const [editSource, setEditSource] = useState({
    name: "",
    base_url: "",
    email: "",
    api_token: "",
    project_key: "",
    space_key: "",
    is_enabled: true
  });
  const sourceInputClass = "w-full min-w-32 rounded border border-line bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950";
  async function load() {
    const sourceResult = await api.sources();
    setSources(sourceResult.data.items);
  }
  useEffect(() => { void load(); }, []);
  async function createSource(event) {
    event.preventDefault();
    const credentials = { email, api_token: apiToken };
    if (type === "jira" && projectKey) credentials.project_key = projectKey;
    if (type === "confluence" && spaceKey) credentials.space_key = spaceKey;
    await api.createSource({ type, name, base_url: baseUrl, credentials, config: { sync_limit: 50 }, is_enabled: true });
    setName(""); setBaseUrl(""); setEmail(""); setApiToken(""); setProjectKey(""); setSpaceKey("");
    await load();
  }
  function startEditSource(source) {
    setEditingSourceId(source.id);
    setEditSource({
      name: source.name,
      base_url: source.base_url,
      email: source.credentials?.email ?? "",
      api_token: source.credentials?.api_token ?? "",
      project_key: source.credentials?.project_key ?? "",
      space_key: source.credentials?.space_key ?? "",
      is_enabled: source.is_enabled
    });
  }
  async function saveSource(source) {
    const credentials = { email: editSource.email, api_token: editSource.api_token };
    if (source.type === "jira" && editSource.project_key) credentials.project_key = editSource.project_key;
    if (source.type === "confluence" && editSource.space_key) credentials.space_key = editSource.space_key;
    await api.updateSource(source.id, {
      name: editSource.name,
      base_url: editSource.base_url,
      credentials,
      config: source.config ?? { sync_limit: 50 },
      is_enabled: editSource.is_enabled
    });
    setEditingSourceId(null);
    await load();
  }
  async function deleteSource(source) {
    if (!window.confirm(`Delete source "${source.name}"? Indexed documents for this source will also be removed.`)) return;
    await api.deleteSource(source.id);
    await load();
  }
  return (
    <div className="grid gap-5 xl:grid-cols-[420px_1fr]">
      <Panel title="Add source">
        <form onSubmit={createSource}>
          <label className="block text-sm font-medium">Type</label>
          <select value={type} onChange={(event) => setType(event.target.value)} className="mt-1 w-full rounded border border-line bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950">
            <option value="confluence">Confluence</option>
            <option value="jira">Jira</option>
          </select>
          <Field label="Name" value={name} onChange={setName} />
          <Field label="Base URL" value={baseUrl} onChange={setBaseUrl} />
          <Field label="Email" value={email} onChange={setEmail} />
          <Field label="API Token" value={apiToken} onChange={setApiToken} type="password" />
          {type === "jira" && <Field label="Project Key (optional)" value={projectKey} onChange={setProjectKey} />}
          {type === "confluence" && <Field label="Space Key (optional)" value={spaceKey} onChange={setSpaceKey} />}
          <button className="mt-4 flex items-center gap-2 rounded bg-brand px-3 py-2 text-sm font-medium text-white"><Plus size={16} /> Save source</button>
        </form>
      </Panel>
      <Panel title="Configured sources">
        <Table
          headers={["Name", "Type", "Base URL", "Email / Token", "Project / Space", "Enabled", "Actions"]}
          rows={sources.map((source) => {
            const isEditing = editingSourceId === source.id;
            return [
              isEditing ? <input value={editSource.name} onChange={(event) => setEditSource({ ...editSource, name: event.target.value })} className={sourceInputClass} /> : source.name,
              source.type,
              isEditing ? <input value={editSource.base_url} onChange={(event) => setEditSource({ ...editSource, base_url: event.target.value })} className="w-full min-w-56 rounded border border-line bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950" /> : source.base_url,
              isEditing ? (
                <div className="space-y-2">
                  <input value={editSource.email} onChange={(event) => setEditSource({ ...editSource, email: event.target.value })} className={sourceInputClass} placeholder="Email" />
                  <input value={editSource.api_token} onChange={(event) => setEditSource({ ...editSource, api_token: event.target.value })} className={sourceInputClass} placeholder="API token" type="password" />
                </div>
              ) : source.credentials?.email ?? "",
              isEditing ? (
                source.type === "jira"
                  ? <input value={editSource.project_key} onChange={(event) => setEditSource({ ...editSource, project_key: event.target.value })} className={sourceInputClass} placeholder="Project key" />
                  : <input value={editSource.space_key} onChange={(event) => setEditSource({ ...editSource, space_key: event.target.value })} className={sourceInputClass} placeholder="Space key" />
              ) : source.credentials?.project_key ?? source.credentials?.space_key ?? "-",
              isEditing ? <label className="inline-flex items-center gap-2"><input type="checkbox" checked={editSource.is_enabled} onChange={(event) => setEditSource({ ...editSource, is_enabled: event.target.checked })} /> Enabled</label> : source.is_enabled ? "Yes" : "No",
              isEditing ? (
                <Actions key={source.id} editing onSave={() => saveSource(source)} onCancel={() => setEditingSourceId(null)} />
              ) : (
                <div key={source.id} className="flex gap-2">
                  <button onClick={() => api.syncSource(source.id).then(load)} className="rounded border border-line p-2 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800" title="Sync"><Play size={15} /></button>
                  <button title="Edit" onClick={() => startEditSource(source)} className="rounded border border-line p-2 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Edit2 size={15} /></button>
                  <button title="Remove" onClick={() => deleteSource(source)} className="rounded border border-line p-2 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:hover:bg-red-950"><Trash2 size={15} /></button>
                </div>
              )
            ];
          })}
        />
      </Panel>
    </div>
  );
}

function Audit() {
  const [logs, setLogs] = useState([]);
  const [filters, setFilters] = useState({ action: "", resource_type: "", date_from: "", date_to: "" });
  const [total, setTotal] = useState(0);

  async function load() {
    const result = await api.auditLogs({ ...filters, limit: 100 });
    setLogs(result.data.items);
    setTotal(result.data.total);
  }

  useEffect(() => { void load(); }, []);

  function exportExcel() {
    const url = api.auditExportUrl(filters);
    const token = localStorage.getItem("access_token");
    fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((response) => response.blob())
      .then((blob) => {
        const href = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = href;
        link.download = "audit_logs.xlsx";
        link.click();
        URL.revokeObjectURL(href);
      });
  }

  return (
    <div className="space-y-5">
      <Panel title="Audit filters">
        <div className="grid gap-3 lg:grid-cols-[1fr_180px_190px_190px_auto_auto] pt-5">
          <input value={filters.action} onChange={(event) => setFilters({ ...filters, action: event.target.value })} placeholder="Action contains..." className="rounded border border-line bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
          <select value={filters.resource_type} onChange={(event) => setFilters({ ...filters, resource_type: event.target.value })} className="rounded border border-line bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" aria-label="Resource filter">
            <option value="">All resources</option>
            <option value="user">User</option>
            <option value="role">Role</option>
            <option value="conversation">Conversation</option>
            <option value="message">Message</option>
            <option value="source">Source</option>
          </select>
          <input type="datetime-local" value={filters.date_from} onChange={(event) => setFilters({ ...filters, date_from: event.target.value })} className="rounded border border-line bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" aria-label="From date" />
          <input type="datetime-local" value={filters.date_to} onChange={(event) => setFilters({ ...filters, date_to: event.target.value })} className="rounded border border-line bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" aria-label="To date" />
          <button onClick={load} className="rounded bg-brand px-4 py-2 text-sm font-medium text-white">Apply</button>
          {/* <button onClick={exportExcel} className="inline-flex items-center justify-center gap-2 rounded border border-line px-4 py-2 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Download size={16} /> Excel</button> */}
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{total} audit records found.</p>
      </Panel>
      <Panel title="Audit logs">
        {/* <button onClick={exportExcel} className="inline-flex items-center justify-center gap-2 rounded border border-line px-4 py-2 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Download size={16} /> Excel</button> */}
        <Table headers={["Action", "Resource", "Resource ID", "Created"]} rows={logs.map((log) => [log.action, log.resource_type, log.resource_id ?? "", new Date(log.created_at).toLocaleString()])} />
      </Panel>
    </div>
  );
}

function Actions({ editing, onSave, onCancel, onEdit, onDelete }) {
  return (
    <div className="flex gap-2">
      {editing ? (
        <>
          <button title="Save" onClick={onSave} className="rounded border border-line p-2 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Save size={15} /></button>
          <button title="Cancel" onClick={onCancel} className="rounded border border-line p-2 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><X size={15} /></button>
        </>
      ) : (
        <>
          <button title="Edit" onClick={onEdit} className="rounded border border-line p-2 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Edit2 size={15} /></button>
          <button title="Remove" onClick={onDelete} className="rounded border border-line p-2 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:hover:bg-red-950"><Trash2 size={15} /></button>
        </>
      )}
    </div>
  );
}

function Metric({ icon, label, value }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 text-brand">{icon}</div>
      <div className="text-sm text-slate-600 dark:text-slate-400">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value.toLocaleString()}</div>
    </div>
  );
}

function Panel({ title, children, className = "" }) {
  return <div className={`rounded-lg border border-line bg-white p-4 dark:border-slate-800 dark:bg-slate-900 ${className}`}><h2 className="font-semibold">{title}</h2>{children}</div>;
}

function Field({ label, value, onChange, type = "text" }) {
  return (
    <>
      <label className="mt-3 block text-sm font-medium">{label}</label>
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 w-full rounded border border-line bg-white px-3 py-2 outline-none focus:border-brand dark:border-slate-700 dark:bg-slate-950" />
    </>
  );
}

function Table({ headers, rows }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-left text-sm text-ink dark:text-slate-100">
        <thead className="border-b border-line bg-slate-50 text-xs uppercase text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
          <tr>{headers.map((header) => <th key={header} className="px-3 py-2 font-medium">{header}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
          {rows.map((row, index) => <tr key={index} className="last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800/70">{row.map((cell, cellIndex) => <td key={cellIndex} className="px-3 py-2 align-top text-slate-700 dark:text-slate-100">{cell}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
