// Intermediario para consultas GetFeatureInfo a servicios WMS externos.
//
// Los servidores externos no envían cabeceras CORS, así que el navegador no
// deja leer sus respuestas si se piden directamente desde el sitio. Por eso
// se piden a una ruta del propio sitio (/wms-proxy/<alias>/...) y Netlify
// (netlify.toml) o Vite en desarrollo (vite.config.ts) las reenvían al
// servidor real. Si se agrega un servidor nuevo, sumarlo en los TRES lugares.

export const WMS_PROXY_HOSTS: Record<string, string> = {
  ideer: "https://geoservicios.entrerios.gov.ar",
  ign: "https://wms.ign.gob.ar",
  inta: "https://geointa.inta.gob.ar",
  conae: "https://geoservicios.conae.gov.ar",
  conae2: "https://geoservicios2.conae.gov.ar",
  ambiente: "https://sig.ambiente.gob.ar",
  segemar: "https://repositorio.segemar.gov.ar",
  terrascope: "https://services.terrascope.be",
};

/** Devuelve la URL a través del intermediario si el host está registrado. */
export function viaWmsProxy(url: string): string {
  for (const [alias, host] of Object.entries(WMS_PROXY_HOSTS)) {
    if (url === host || url.startsWith(`${host}/`)) {
      return `/wms-proxy/${alias}${url.slice(host.length)}`;
    }
  }
  return url;
}

/**
 * Interpreta una respuesta GetFeatureInfo en XML (GML de GeoServer/MapServer o
 * FIELDS de ArcGIS) y devuelve los atributos del primer elemento, o null.
 */
export function parseFeatureInfoXml(text: string): Record<string, unknown> | null {
  if (typeof DOMParser === "undefined") return null;
  const doc = new DOMParser().parseFromString(text, "text/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) return null;

  // ArcGIS: <FIELDS campo1="..." campo2="..."/>
  const fields = doc.getElementsByTagName("FIELDS")[0];
  if (fields && fields.attributes.length > 0) {
    const props: Record<string, unknown> = {};
    for (const attr of Array.from(fields.attributes)) props[attr.name] = attr.value;
    return props;
  }

  // GML: <gml:featureMember><ns:capa><ns:campo>valor</ns:campo>...</ns:capa>
  const members = [
    ...Array.from(doc.getElementsByTagNameNS("*", "featureMember")),
    ...Array.from(doc.getElementsByTagNameNS("*", "member")),
  ];
  const feature = members[0]?.firstElementChild;
  if (feature) {
    const props: Record<string, unknown> = {};
    for (const child of Array.from(feature.children)) {
      if (child.children.length === 0) props[child.localName] = child.textContent?.trim() ?? "";
    }
    if (Object.keys(props).length > 0) return props;
  }
  return null;
}
