"use client";

/** Carte thermique d'Abidjan : un point pulsant par commune, proportionnel au nombre de pièces. */

import "@/styles/leaflet.css";

import L from "leaflet";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, Tooltip, useMap } from "react-leaflet";

import { ABIDJAN_CENTER, COMMUNE_CENTERS } from "@/lib/constants";
import type { CountByLabel } from "@/lib/types";

function heatIcon(count: number, max: number) {
  const size = Math.round(18 + 46 * Math.sqrt(count / Math.max(max, 1)));
  const core = Math.max(10, Math.round(size * 0.42));
  return L.divIcon({
    className: "orea-marker",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div class="heat-dot" style="width:${size}px;height:${size}px"><span style="width:${core}px;height:${core}px"></span></div>`,
  });
}

/**
 * Tuiles OSM standard (gratuites, sans clé), adoucies pour mettre les points en
 * avant : désaturées en mode clair, inversées en « carte de nuit » en mode sombre.
 */
function ThemedTiles() {
  const map = useMap();
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const pane = map.getPane("tilePane");
    if (!pane) return;
    pane.style.filter =
      resolvedTheme === "dark"
        ? "invert(1) hue-rotate(180deg) brightness(0.82) contrast(0.92) saturate(0.35)"
        : "saturate(0.25) brightness(1.04) contrast(0.95)";
  }, [map, resolvedTheme]);
  return null;
}

export default function HeatMapInner({ data }: { data: CountByLabel[] }) {
  const max = Math.max(...data.map((d) => d.count), 1);
  // Nouvelle carte à chaque remontage (voir relay-map-inner) : react-leaflet
  // réutiliserait sinon une carte déjà détruite au retour sur la page.
  const [mapKey, setMapKey] = useState(0);
  useEffect(() => () => setMapKey((key) => key + 1), []);
  return (
    <MapContainer
      key={mapKey}
      center={ABIDJAN_CENTER}
      zoom={11}
      scrollWheelZoom={false}
      zoomControl={false}
      attributionControl
      className="h-full w-full"
      style={{ background: "var(--muted)" }}
    >
      {/* Tuiles OpenStreetMap (gratuites, sans clé), adoucies par filtre CSS. */}
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ThemedTiles />
      {data
        .filter((d) => COMMUNE_CENTERS[d.key])
        .map((d) => (
          <Marker key={d.key} position={COMMUNE_CENTERS[d.key]} icon={heatIcon(d.count, max)} keyboard={false}>
            <Tooltip direction="top" offset={[0, -12]} opacity={1} permanent={d.count === max}>
              <strong>{d.label}</strong> · {d.count} pièce{d.count > 1 ? "s" : ""}
            </Tooltip>
          </Marker>
        ))}
    </MapContainer>
  );
}
