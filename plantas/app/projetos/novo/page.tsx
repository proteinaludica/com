"use client";

import { useRouter } from "next/navigation";
import { ProjectForm } from "@/components/ProjectForm";
import { TopBar } from "@/components/TopBar";
import { supabase } from "@/lib/supabase/client";

export default function NovoProjetoPage() {
  const router = useRouter();
  return (
    <>
      <TopBar crumbs={[{ label: "Novo projeto" }]} />
      <main className="mx-auto w-full max-w-2xl flex-1 p-4">
        <h1 className="mb-4 text-xl font-bold">Novo projeto</h1>
        <div className="card p-4">
          <ProjectForm
            submitLabel="Criar projeto"
            onCancel={() => router.push("/")}
            onSubmit={async (v) => {
              const { data, error } = await supabase().from("projects").insert(v).select("id").single();
              if (error) throw error;
              router.replace(`/projetos/${data.id}`);
            }}
          />
        </div>
      </main>
    </>
  );
}
