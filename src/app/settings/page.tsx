"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function SettingsPage() {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [services, setServices] = useState<Array<{ name: string; connected: boolean }>>([]);

  useEffect(() => {
    api<{ name: string; location: string }>("/api/company")
      .then((data) => {
        setName(data.name);
        setLocation(data.location);
      })
      .catch((err: Error) => setError(err.message));
    api<{ services: Array<{ name: string; connected: boolean }> }>("/api/office/services")
      .then((data) => setServices(data.services))
      .catch(() => undefined);
  }, []);

  async function onSave(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaved("");
    try {
      await api("/api/company", {
        method: "PATCH",
        body: JSON.stringify({ name, location, phone }),
      });
      setSaved("Company details saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings");
    }
  }

  return (
    <form onSubmit={onSave} className="yard-card p-5 space-y-3 max-w-lg">
      <h1 className="display text-4xl">Company settings</h1>
      <label className="block font-bold">
        Company name
        <input className="yard-input mt-1" value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} />
      </label>
      <label className="block font-bold">
        Location
        <input className="yard-input mt-1" value={location} onChange={(event) => setLocation(event.target.value)} />
      </label>
      <label className="block font-bold">
        Office phone
        <input className="yard-input mt-1" value={phone} onChange={(event) => setPhone(event.target.value)} />
      </label>
      {error && <p className="font-bold text-[var(--red)]">{error}</p>}
      {saved && <p className="font-bold text-[var(--green)]">{saved}</p>}
      <button className="yard-btn yard-btn-primary" type="submit">Save</button>
      <section className="space-y-2 pt-3">
        <h2 className="font-bold">Connected services</h2>
        {services.map((service) => (
          <p key={service.name}>
            {service.name}: {service.connected ? "Connected" : "Not connected"}
          </p>
        ))}
      </section>
    </form>
  );
}
