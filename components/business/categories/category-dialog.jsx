"use client";

import { Scissors, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import Modal from "@/components/ui/modal";
import VariantEditor from "@/components/business/categories/variant-editor";
import AddonEditor from "@/components/business/categories/addon-editor";

export default function CategoryDialog({
  open,
  setOpen,
  isService,
  editing,
  labels,
  save,
  saving,
  f,
  setF,
  categoryIconList,
  flagDefs,
}) {
  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      maxWidth="max-w-2xl"
      title={
        <span className="flex items-center gap-2">
          {isService && <Scissors className="h-4 w-4 text-primary" />}

          {editing ? labels.dialogEdit : labels.dialogNew}
        </span>
      }
      onSave={save}
      requireChanges={Boolean(editing)}
      saving={saving}
      saveLabel={editing ? labels.saveEdit : labels.saveNew}
      bodyClassName="space-y-5"
    >
      <div className="space-y-5">
        {/* =================================================
              BASICS
          ================================================== */}

        <div className="grid grid-cols-[1fr,auto] gap-3">
          <div>
            <Label>{isService ? "Service category name *" : "Name *"}</Label>

            <Input
              placeholder={labels.namePlaceholder}
              value={f.name}
              onChange={(e) =>
                setF({
                  ...f,
                  name: e.target.value,
                })
              }
              autoFocus
              maxLength={50}
            />
          </div>

          <div>
            <Label>Icon</Label>

            <Input
              value={f.icon}
              onChange={(e) =>
                setF({
                  ...f,
                  icon: e.target.value,
                })
              }
              className="w-20 text-center text-lg"
              maxLength={4}
            />
          </div>
        </div>

        {/* =================================================
              ICONS
          ================================================== */}

        <div className="flex flex-wrap gap-1">
          {categoryIconList.map((i) => (
            <button
              key={i}
              type="button"
              onClick={() =>
                setF({
                  ...f,
                  icon: i,
                })
              }
              className={`h-8 w-8 rounded-lg text-lg hover:bg-muted ${f.icon === i ? "bg-primary text-primary-foreground hover:bg-primary/90" : ""}`}
            >
              {i}
            </button>
          ))}
        </div>

        {/* =================================================
              CUSTOMIZATION TEMPLATE
          ================================================== */}

        <div className="rounded-xl border bg-muted p-4">
          <div className="mb-1 flex items-center gap-2">
            {isService ? (
              <Sparkles className="h-4 w-4 text-primary" />
            ) : (
              <Sparkles className="h-4 w-4 text-primary" />
            )}

            <div className="text-sm font-semibold">
              {labels.customizationTitle}
            </div>
          </div>

          <p className="mb-4 text-xs text-muted-foreground">
            {labels.customizationDescription}
          </p>

          {/* =================================================
                BOOLEAN FLAGS
            ================================================== */}

          <div className="mb-5 space-y-2">
            {flagDefs.map((fd) => (
              <label
                key={fd.key}
                className="flex cursor-pointer items-start gap-3 rounded-lg p-2 hover:bg-card"
              >
                <Switch
                  checked={!!f.customFlags?.[fd.key]}
                  onCheckedChange={(v) =>
                    setF({
                      ...f,

                      customFlags: {
                        ...(f.customFlags || {}),
                        [fd.key]: v,
                      },
                    })
                  }
                />

                <div>
                  <div className="text-sm font-medium">{fd.label}</div>

                  <div className="text-xs text-muted-foreground">
                    {fd.hint}
                  </div>
                </div>
              </label>
            ))}
          </div>

          {/* =================================================
                VARIANTS / SERVICE OPTIONS
            ================================================== */}

          <VariantEditor f={f} setF={setF} isService={isService} labels={labels} />

          {/* =================================================
                ADDONS / EXTRAS
            ================================================== */}

          <AddonEditor f={f} setF={setF} labels={labels} />
        </div>
      </div>
    </Modal>
  );
}
