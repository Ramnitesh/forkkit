"use client";
import { useState, useRef } from "react";
import { format } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Clock, CalendarIcon } from "lucide-react";

function toLocalValue(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function ClockPicker({ date, onChange }) {
  const [mode, setMode] = useState("hour");
  const ref = useRef(null);
  const h24 = date.getHours();
  const min = date.getMinutes();
  const isPM = h24 >= 12;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;

  const onClick = (e) => {
    const r = ref.current.getBoundingClientRect();
    const cx = r.width / 2,
      cy = r.height / 2;
    const x = e.clientX - r.left - cx;
    const y = e.clientY - r.top - cy;
    let ang = (Math.atan2(x, -y) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    if (mode === "hour") {
      let h = Math.round(ang / 30) % 12;
      if (h === 0) h = 12;
      const newH = isPM ? (h === 12 ? 12 : h + 12) : h === 12 ? 0 : h;
      const nd = new Date(date);
      nd.setHours(newH);
      onChange(nd);
      setMode("minute");
    } else {
      const nd = new Date(date);
      nd.setMinutes(Math.round(ang / 6) % 60);
      onChange(nd);
    }
  };

  const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  const hourAngle = (h12 % 12) * 30 + min * 0.5;
  const minuteAngle = min * 6;

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex bg-muted p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setMode("hour")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold ${mode === "hour" ? "bg-black text-white" : "text-muted-foreground"}`}
          >
            Hour
          </button>
          <button
            type="button"
            onClick={() => setMode("minute")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold ${mode === "minute" ? "bg-black text-white" : "text-muted-foreground"}`}
          >
            Minute
          </button>
        </div>
        <div className="flex rounded-xl border bg-background p-1">
          <button
            type="button"
            onClick={() => {
              if (h24 >= 12) {
                const nd = new Date(date);
                nd.setHours(h24 - 12);
                onChange(nd);
              }
            }}
            className={`px-3 py-1 rounded-lg text-xs font-bold ${!isPM ? "bg-black text-white" : ""}`}
          >
            AM
          </button>
          <button
            type="button"
            onClick={() => {
              if (h24 < 12) {
                const nd = new Date(date);
                nd.setHours(h24 + 12);
                onChange(nd);
              }
            }}
            className={`px-3 py-1 rounded-lg text-xs font-bold ${isPM ? "bg-black text-white" : ""}`}
          >
            PM
          </button>
        </div>
      </div>

      <div className="flex justify-center">
        <div
          ref={ref}
          onClick={onClick}
          className="relative rounded-full border-2 bg-gray-100"
          style={{ width: "240px", height: "240px" }}
        >
          {/* MINUTE HAND - BLUE LONG */}
          <div
            style={{
              position: "absolute",
              left: "50%",
              bottom: "50%",
              width: "2px",
              height: "85px",
              background: "blue",
              transformOrigin: "bottom center",
              transform: `translateX(-50%) rotate(${minuteAngle}deg)`,
              zIndex: 10,
            }}
          />

          {/* HOUR HAND - RED SHORT THICK */}
          <div
            style={{
              position: "absolute",
              left: "50%",
              bottom: "50%",
              width: "6px",
              height: "60px",
              background: "red",
              transformOrigin: "bottom center",
              transform: `translateX(-50%) rotate(${hourAngle}deg)`,
              zIndex: 20,
              borderRadius: "3px",
            }}
          />

          {/* CENTER */}
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              width: "12px",
              height: "12px",
              background: "black",
              borderRadius: "50%",
              transform: "translate(-50%,-50%)",
              zIndex: 30,
            }}
          />

          {(mode === "hour" ? HOURS : MINUTES).map((num, i) => {
            const rad = (i * 30 * Math.PI) / 180;
            const x = Math.sin(rad) * 90;
            const y = -Math.cos(rad) * 90;
            const sel =
              mode === "hour"
                ? num === h12
                : (Math.round(min / 5) * 5) % 60 === num;
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: `calc(50% + ${x}px)`,
                  top: `calc(50% + ${y}px)`,
                  transform: "translate(-50%,-50%)",
                }}
              >
                <button
                  type="button"
                  className={`w-9 h-9 rounded-full text-xs font-bold border-2 flex items-center justify-center ${sel ? "bg-orange-500 text-white border-orange-500" : "bg-white border-gray-300"}`}
                >
                  {mode === "hour" ? num : String(num).padStart(2, "0")}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="text-center text-xs">
        Hour: {h12} {isPM ? "PM" : "AM"} - Minute: {min} - H:
        {Math.round(hourAngle)}° M:{minuteAngle}°
      </div>
    </div>
  );
}

export function ScheduledDateTimeField({ fieldTitle, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("date");
  const selected = value ? new Date(value) : undefined;
  const workingDate = selected || new Date();

  return (
    <div className="space-y-2">
      {/* Title + Clear on right side */}
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium">
          {fieldTitle}{" "}
          <span className="text-muted-foreground text-xs ml-1">optional</span>
        </label>

        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="text-xs font-bold px-2.5 py-1 rounded-lg border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition"
          >
            Clear ✕
          </button>
        )}
      </div>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            type="button"
            className="w-full justify-between rounded-2xl h-12 px-4 bg-background"
          >
            <span className="flex items-center gap-3">
              <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-orange-400 via-rose-500 to-fuchsia-500 flex items-center justify-center text-white">
                <CalendarIcon size={14} />
              </span>
              <span
                className={selected ? "font-medium" : "text-muted-foreground"}
              >
                {selected
                  ? format(selected, "dd MMM, hh:mm a")
                  : "Pick date & time"}
              </span>
            </span>
            <Clock size={16} className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>

        <PopoverContent
          className="w- p-0 rounded-2xl bg-background border shadow-2xl overflow-hidden"
          align="end"
        >
          <div className="flex gap-2 p-2 bg-muted/50 border-b">
            <button
              type="button"
              onClick={() => setTab("date")}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${tab === "date" ? "bg-background shadow border" : "text-muted-foreground"}`}
            >
              📅 Date
            </button>
            <button
              type="button"
              onClick={() => setTab("time")}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${tab === "time" ? "bg-background shadow border" : "text-muted-foreground"}`}
            >
              🕒 Time
            </button>
          </div>

          <div className="bg-background">
            {tab === "date" ? (
              <>
                <Calendar
                  mode="single"
                  selected={selected}
                  onSelect={(d) => {
                    if (!d) return;
                    const nd = new Date(d);
                    nd.setHours(
                      workingDate.getHours(),
                      workingDate.getMinutes(),
                      0,
                      0,
                    );
                    if (new Date() > nd)
                      nd.setMinutes(new Date().getMinutes() + 5);
                    onChange(toLocalValue(nd));
                    setTab("time");
                  }}
                  disabled={(d) =>
                    d < new Date(new Date().setHours(0, 0, 0, 0))
                  }
                />
                <div className="p-3 pt-0 flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1 rounded-xl"
                    onClick={() => {
                      const nd = new Date();
                      nd.setMinutes(nd.getMinutes() + 5);
                      onChange(toLocalValue(nd));
                      setTab("time");
                    }}
                  >
                    Use Today
                  </Button>
                  <Button
                    type="button"
                    className="flex-1 rounded-xl bg-foreground text-background"
                    onClick={() => setTab("time")}
                  >
                    Next →
                  </Button>
                </div>
              </>
            ) : (
              <div className="p-3 space-y-3">
                <ClockPicker
                  date={workingDate}
                  onChange={(nd) => onChange(toLocalValue(nd))}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl"
                    onClick={() => setTab("date")}
                  >
                    ← Date
                  </Button>
                  <Button
                    type="button"
                    className="rounded-xl bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-500 text-white border-0"
                    onClick={() => setOpen(false)}
                  >
                    {value ? "Done" : "Close"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
