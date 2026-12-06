"use client";

import { CrudTable } from "./crud-table";
import { PageHeader } from "./page-header";
import type { ResourceConfig } from "@/lib/resources";

export function ResourcePage({ config }: { config: ResourceConfig }) {
  return (
    <div className="space-y-5">
      <PageHeader title={config.title} description={config.description} />
      <CrudTable
        endpoint={config.endpoint}
        entityLabel={config.entityLabel}
        fields={config.fields}
        columns={config.columns}
        emptyHint={config.emptyHint}
      />
    </div>
  );
}
