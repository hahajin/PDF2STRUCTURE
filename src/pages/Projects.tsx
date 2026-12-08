import React, { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { FileText, FolderOpen, Plus, Trash2, LogOut, Pencil, Printer, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { Toolbox } from "@/features/toolbox/Toolbox";

export interface Project {
  id: string;
  name: string;
  user_id: string;
  created_at: string;
}

export default function Projects() {
  const [, navigate] = useLocation();
  const { user, signOut } = useAuth();
  const userId = user?.id;
  // null until the first successful load
  const [list, setList] = useState<Project[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const projects = list ?? [];
  const loading = list === null && !loadError;
  const [newProjectName, setNewProjectName] = useState("");
  const [creating, setCreating] = useState(false);

  const loadProjects = useCallback(async () => {
    if (!userId) return;
    setRefreshing(true);
    setLoadError(null);
    const { data, error } = await supabase
      .from("projects")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) setLoadError(error.message);
    else setList(data ?? []);
    setRefreshing(false);
  }, [userId]);

  useEffect(() => {
    if (!userId) { navigate("/login"); return; }
    void loadProjects();
  }, [userId, navigate, loadProjects]);

  async function handleCreate() {
    const name = newProjectName.trim();
    if (!name) { toast.error("Enter a project name."); return; }
    if (!user) return;

    setCreating(true);
    const { data, error } = await supabase
      .from("projects")
      .insert([{ name, user_id: user.id }])
      .select()
      .single();
    if (error) {
      toast.error("Failed to create project: " + error.message);
    } else {
      setList((previous) => [data, ...(previous ?? [])]);
      setNewProjectName("");
      toast.success("Project created.");
    }
    setCreating(false);
  }

  async function handleDelete(project: Project) {
    if (!user) return;
    const confirmed = window.confirm(`Delete project "${project.name}"?`);
    if (!confirmed) return;

    const { error } = await supabase.from("projects").delete().eq("id", project.id);
    if (error) { toast.error("Failed to delete project: " + error.message); return; }
    setList((previous) => previous?.filter((p) => p.id !== project.id) ?? null);
    toast.success("Project deleted.");
  }

  async function handleRename(project: Project) {
    if (!user) return;
    const name = window.prompt("Enter a new project name", project.name)?.trim();
    if (!name) return;

    const { error } = await supabase.from("projects").update({ name }).eq("id", project.id);
    if (error) { toast.error("Failed to rename project: " + error.message); return; }
    setList((previous) => previous?.map((p) => (p.id === project.id ? { ...p, name } : p)) ?? null);
    toast.success("Project renamed.");
  }

  async function handleLogout() {
    const result = await signOut();
    if (result.error) { toast.error(result.error.message); return; }
    navigate("/login");
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="h-16 border-b border-border bg-card flex items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-primary rounded flex items-center justify-center text-primary-foreground font-bold">PDF</div>
          <div>
            <div className="font-semibold text-sm">Test-PDF Editor</div>
            <div className="text-xs text-muted-foreground">Project Management</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground hidden sm:inline">{user?.email}</span>
          <Button variant="outline" size="sm" onClick={handleLogout} className="gap-2">
            <LogOut className="w-4 h-4" />Sign out
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">My Projects</h1>
          <nav aria-label="Page sections" className="flex flex-wrap gap-3 text-sm">
            <a className="text-primary underline-offset-4 hover:underline" href="#toolbox">Browse Toolbox</a>
            <a className="text-primary underline-offset-4 hover:underline" href="#calculation-reports">Calculation reports</a>
          </nav>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-labelledby="project-list-heading" className="min-w-0">
            <div className="bg-card border border-border rounded-xl p-5 mb-6">
              <div className="flex items-center gap-2 mb-3">
                <Plus className="w-4 h-4 text-primary" />
                <h2 className="font-medium">New Project</h2>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Input
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  aria-label="Project name"
                  placeholder="e.g. Auckland Warehouse - PDF Markup"
                  onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); }}
                />
                <Button onClick={handleCreate} disabled={creating}>
                  {creating ? "Creating..." : "Create Project"}
                </Button>
              </div>
            </div>

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 id="project-list-heading" className="font-medium">Projects</h2>
              <div className="flex items-center gap-3">
                <span role="status" className="text-xs text-muted-foreground">{refreshing && list !== null ? 'Updating projects…' : `${projects.length} projects`}</span>
                <Button variant="outline" size="sm" disabled={refreshing} onClick={() => void loadProjects()} className="gap-2">
                  <RefreshCw className="h-4 w-4" />Refresh projects
                </Button>
              </div>
            </div>

            {loadError && <div role="alert" className="mb-4 break-words text-sm text-destructive">{list !== null ? 'Could not update projects. Showing the previously loaded list. ' : 'Could not load projects. '}{loadError} · Use Refresh projects to retry.</div>}

            {loading ? (
              <div role="status" className="text-sm text-muted-foreground py-12 text-center">Loading projects...</div>
            ) : list === null ? null : projects.length === 0 ? (
              <div className="border border-dashed border-border rounded-xl py-20 text-center">
                <FolderOpen className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
                <p className="font-medium">No projects yet</p>
                <p className="text-sm text-muted-foreground mt-1">Create a project to get started with PDF Editor</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-4">
                {projects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    onOpen={() => navigate(`/editor/${project.id}`)}
                    onDelete={() => handleDelete(project)}
                    onRename={() => handleRename(project)}
                  />
                ))}
              </div>
            )}
          </section>
          <Toolbox />
        </div>

        <section id="calculation-reports" aria-labelledby="calculation-reports-heading" className="mt-6 rounded-xl border border-border bg-card p-5">
          <h2 id="calculation-reports-heading" className="flex items-center gap-2 font-semibold">
            <Printer className="h-4 w-4 text-primary" aria-hidden="true" />
            Calculation reports
          </h2>
          <p id="calculation-reports-description" className="mt-1 text-sm text-muted-foreground">
            Coming later. Print one completed online calculation or select multiple completed cases to print together.
          </p>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Report printing" aria-describedby="calculation-reports-description">
            <Button type="button" variant="outline" size="sm" disabled>Print single report</Button>
            <Button type="button" variant="outline" size="sm" disabled>Print selected cases</Button>
          </div>
        </section>
      </main>
    </div>
  );
}

function ProjectCard({ project, onOpen, onDelete, onRename }: { project: Project; onOpen: () => void; onDelete: () => void; onRename: () => void }) {
  return (
    <div className="bg-card border border-border rounded-xl p-5 hover:border-primary/40 hover:shadow-sm transition-all">
      <div className="flex items-start justify-between">
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
          <FileText className="w-5 h-5 text-primary" />
        </div>
        <div className="flex gap-1">
          <button onClick={onRename} className="w-8 h-8 rounded hover:bg-muted flex items-center justify-center" title="Rename">
            <Pencil className="w-4 h-4 text-muted-foreground" />
          </button>
          <button onClick={onDelete} className="w-8 h-8 rounded hover:bg-destructive/10 flex items-center justify-center" title="Delete">
            <Trash2 className="w-4 h-4 text-destructive" />
          </button>
        </div>
      </div>
      <h3 className="font-medium mt-4 truncate">{project.name}</h3>
      <p className="text-xs text-muted-foreground mt-3">Created on {new Intl.DateTimeFormat("en-NZ", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(project.created_at))}</p>
      <Button className="w-full mt-5 gap-2" size="sm" onClick={onOpen}>
        <FolderOpen className="w-4 h-4" />Open Project
      </Button>
    </div>
  );
}
