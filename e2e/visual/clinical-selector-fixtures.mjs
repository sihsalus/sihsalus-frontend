const prefix = "c0000000-0000-4000-8000-000000000";
const id = (suffix) => prefix + suffix;
export const cases = [
  {
    name: "cred",
    patient: id("301"),
    birthDate: "2025-06-04",
    program: "Control de Niño Sano",
    dashboard: "cred-dashboard",
    title: "Crecimiento y desarrollo",
    open: "Abrir formularios del control",
  },
  {
    name: "gestantes",
    patient: id("302"),
    birthDate: "1995-06-04",
    program: "Madre Gestante",
    dashboard: "maternal-care-dashboard",
    title: "Gestantes",
    open: "Formularios de salud materna",
  },
];
const location = {
  uuid: id("100"),
  name: "Consultorio sintético",
  display: "Consultorio sintético",
};
const staff = {
  uuid: id("200"),
  name: "Profesional de prueba",
  display: "Profesional de prueba",
};
const list = (results) => ({ results, links: [] });

// Requests are fulfilled in the browser context. No clinical server is contacted.
export function fixtureResponse(url, scenario, modules) {
  const { patient, program, birthDate } = scenario;
  const label =
    scenario.name === "cred" ? "Infancia de prueba" : "Gestación de prueba";
  const name = { givenName: label, familyName: "Sintético" };
  const person = {
    uuid: patient,
    display: label,
    gender: "F",
    birthdate: birthDate,
    dead: false,
    names: [name],
    attributes: [],
    addresses: [],
  };
  const visit = {
    uuid: id(scenario.name === "cred" ? "401" : "402"),
    patient: { uuid: patient },
    location,
    visitType: { uuid: id("700"), display: "Consulta de prueba" },
    startDatetime: "2026-11-20T09:00:00-05:00",
    stopDatetime: null,
    encounters: [],
    voided: false,
  };
  const user = {
    uuid: id("600"),
    username: "synthetic-test",
    display: staff.display,
    person: staff,
    userProperties: { defaultLocale: "es" },
    roles: [{ name: "System Developer", display: "System Developer" }],
    privileges: [],
  };
  if (url.pathname.includes("/R4/Patient/")) {
    return {
      resourceType: "Patient",
      id: patient,
      active: true,
      gender: "female",
      birthDate,
      name: [
        { use: "official", text: label, given: [label], family: "Sintético" },
      ],
      identifier: [
        {
          use: "usual",
          value: "DEMO",
          type: { text: "Identificador de prueba" },
        },
      ],
    };
  }
  if (url.pathname.includes("/R4/"))
    return { resourceType: "Bundle", type: "searchset", total: 0, entry: [] };
  const path = url.pathname.split("/rest/v1/")[1] ?? "";
  const [resource, key] = path.split("/");
  switch (resource) {
    case "session":
      return {
        authenticated: true,
        locale: "es",
        sessionId: "local-preview",
        sessionLocation: location,
        currentProvider: staff,
        user,
      };
    case "module":
      return list(modules);
    case "patient":
      return {
        uuid: patient,
        display: label,
        person,
        identifiers: [
          {
            uuid: id("800"),
            identifier: "DEMO",
            identifierType: { name: "Identificador de prueba" },
            preferred: true,
          },
        ],
        voided: false,
      };
    case "person":
      return person;
    case "user":
      return key ? user : list([user]);
    case "provider":
      return key ? staff : list([staff]);
    case "location":
      return key ? location : list([location]);
    case "visit":
      return key ? visit : list([visit]);
    case "programenrollment":
      return list([
        {
          uuid: id("900"),
          program: { uuid: id("901"), name: program, display: program },
          dateEnrolled: birthDate,
          dateCompleted: null,
          voided: false,
          location,
        },
      ]);
    case "systemsetting":
      return key?.startsWith("visits") ? { value: "true" } : list([]);
    case "appui":
      return { sessionLocation: location };
    case "appointments":
      return [];
    case "conceptreferences":
      return {};
    default:
      return list([]);
  }
}
