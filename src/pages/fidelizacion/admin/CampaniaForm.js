import React, { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  Container,
  Form,
  Row,
  Spinner,
} from "react-bootstrap";
import { useNavigate, useParams } from "react-router-dom";

const API_URL = process.env.REACT_APP_API_URL;

const toInputDateTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
};

const initialForm = {
  nombre: "",
  descripcion: "",
  fecha_inicio: "",
  fecha_fin: "",
  estado: "borrador",
  prioridad: 1,
  tipo: "general",
  comercios_ids: [],
};
const CampaniaForm = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const isEdit = Boolean(id);

  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [comercios, setComercios] = useState([]);
  const [loadingComercios, setLoadingComercios] = useState(true);
  const [errorComercios, setErrorComercios] = useState("");
  const [filtroComercios, setFiltroComercios] = useState("");
  const [campaniaCargada, setCampaniaCargada] = useState(!isEdit);

  useEffect(() => {
    if (isEdit) cargarCampania();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    cargarComercios();
  }, []);

  const cargarComercios = async () => {
    try {
      setLoadingComercios(true);
      setErrorComercios("");

      const response = await fetch(
        `${API_URL}/fidelizacion/admin/comercios`,
        {
          method: "GET",
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.ok) {
        throw new Error(
          data.message || "No se pudieron cargar los comercios"
        );
      }

      const listado = Array.isArray(data.data)
        ? data.data
        : [];

      listado.sort((a, b) =>
        String(a.nombre_fantasia || "").localeCompare(
          String(b.nombre_fantasia || ""),
          "es"
        )
      );

      setComercios(listado);

    } catch (err) {
      console.error("[CampaniaForm cargarComercios]", err);

      setErrorComercios(
        err.message || "Error al cargar comercios asociados"
      );
    } finally {
      setLoadingComercios(false);
    }
  };

  const cargarCampania = async () => {
    try {
      setLoading(true);
      setCampaniaCargada(false);
      setError("");

      const response = await fetch(
        `${API_URL}/fidelizacion/admin/campanias/${id}`,
        {
          method: "GET",
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.ok) {
        setError(data.message || "No se pudo cargar la campaña");
        return;
      }

      const c = data.data;

      setForm({
        nombre: c.nombre || "",
        descripcion: c.descripcion || "",
        fecha_inicio: toInputDateTime(c.fecha_inicio),
        fecha_fin: toInputDateTime(c.fecha_fin),
        estado: c.estado || "borrador",
        prioridad: c.prioridad ?? 1,
        tipo: c.tipo || "general",

        comercios_ids: Array.isArray(c.comercios_ids)
          ? c.comercios_ids.map(String)
          : Array.isArray(c.comerciosAsignados)
            ? c.comerciosAsignados.map((item) =>
              String(item.id)
            )
            : [],
      });

      setCampaniaCargada(true);

    } catch (err) {
      console.error("[CampaniaForm cargarCampania]", err);
      setError("Error de conexión al cargar campaña");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const toggleComercio = (comercioId) => {
    const id = String(comercioId);

    setForm((prev) => {
      const seleccionado = prev.comercios_ids.includes(id);

      return {
        ...prev,
        comercios_ids: seleccionado
          ? prev.comercios_ids.filter((item) => item !== id)
          : [...prev.comercios_ids, id],
      };
    });
  };

  const comerciosFiltrados = comercios.filter((comercio) => {
    const texto = `
    ${comercio.nombre_fantasia || ""}
    ${comercio.razon_social || ""}
    ${comercio.documento_numero || ""}
    ${comercio.domicilio || ""}
  `.toLowerCase();

    return texto.includes(
      filtroComercios.trim().toLowerCase()
    );
  });

  const seleccionarTodosComercios = () => {
    setForm((prev) => ({
      ...prev,
      comercios_ids: [
        ...new Set([
          ...prev.comercios_ids,
          ...comerciosFiltrados.map((comercio) =>
            String(comercio.id)
          ),
        ]),
      ],
    }));
  };

  const quitarTodosComercios = () => {
    setForm((prev) => ({
      ...prev,
      comercios_ids: [],
    }));
  };

  const validar = () => {
    setError("");

    if (isEdit && !campaniaCargada) {
      setError("No se pudo cargar la campaña original");
      return false;
    }

    if (!form.nombre.trim()) {
      setError("El nombre de la campaña es obligatorio");
      return false;
    }

    if (!form.fecha_inicio) {
      setError("La fecha de inicio es obligatoria");
      return false;
    }

    if (
      form.fecha_fin &&
      new Date(form.fecha_fin) < new Date(form.fecha_inicio)
    ) {
      setError(
        "La fecha de fin no puede ser anterior a la fecha de inicio"
      );
      return false;
    }

    if (form.tipo === "por_comercio") {
      if (loadingComercios || errorComercios) {
        setError(
          "Primero debe cargarse el listado de comercios"
        );
        return false;
      }

      if (
        form.estado === "activa" &&
        form.comercios_ids.length === 0
      ) {
        setError(
          "Una campaña activa por comercio debe tener al menos un comercio asignado"
        );
        return false;
      }
    }

    return true;
  };

  const buildPayload = () => ({
    nombre: form.nombre.trim(),
    descripcion: form.descripcion,

    fecha_inicio: form.fecha_inicio
      ? new Date(form.fecha_inicio)
      : null,

    fecha_fin: form.fecha_fin
      ? new Date(form.fecha_fin)
      : null,

    estado: form.estado,

    prioridad: Number(form.prioridad || 1),

    tipo: form.tipo,

    comercios_ids:
      form.tipo === "por_comercio"
        ? form.comercios_ids.map(String)
        : [],
  });
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validar()) return;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const url = isEdit
        ? `${API_URL}/fidelizacion/admin/campanias/${id}`
        : `${API_URL}/fidelizacion/admin/campanias`;

      const method = isEdit ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(buildPayload()),
      });

      const data = await response.json();

      if (!response.ok || !data.ok) {
        setError(data.message || "No se pudo guardar la campaña");
        return;
      }

      setSuccess(data.message || "Campaña guardada correctamente");

      setTimeout(() => {
        navigate("/fidelizacion/campanias");
      }, 600);
    } catch (err) {
      console.error("[CampaniaForm handleSubmit]", err);
      setError("Error de conexión al guardar campaña");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Container fluid className="py-5 text-center">
        <Spinner animation="border" />
        <p className="mt-3">Cargando campaña...</p>
      </Container>
    );
  }

  return (
    <Container fluid className="py-4">
      <h3 className="fw-bold mb-1">
        {isEdit ? "Editar Campaña" : "Nueva Campaña"}
      </h3>
      <p className="text-muted">
        Configurá la campaña activa que utilizará la ruleta.
      </p>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Card className="shadow-sm border-0">
        <Card.Body>
          <Form onSubmit={handleSubmit}>
            <Row>
              <Col md={8}>
                <Form.Group className="mb-3">
                  <Form.Label>Nombre *</Form.Label>
                  <Form.Control
                    name="nombre"
                    value={form.nombre}
                    onChange={handleChange}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group className="mb-3">
                  <Form.Label>Estado</Form.Label>
                  <Form.Select
                    name="estado"
                    value={form.estado}
                    onChange={handleChange}
                    disabled={saving}
                  >
                    <option value="borrador">Borrador</option>
                    <option value="activa">Activa</option>
                    <option value="pausada">Pausada</option>
                    <option value="finalizada">Finalizada</option>
                    <option value="cancelada">Cancelada</option>
                  </Form.Select>
                </Form.Group>
              </Col>

              <Col md={12}>
                <Form.Group className="mb-3">
                  <Form.Label>Descripción</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={3}
                    name="descripcion"
                    value={form.descripcion}
                    onChange={handleChange}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group className="mb-3">
                  <Form.Label>Fecha inicio *</Form.Label>
                  <Form.Control
                    type="datetime-local"
                    name="fecha_inicio"
                    value={form.fecha_inicio}
                    onChange={handleChange}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group className="mb-3">
                  <Form.Label>Fecha fin</Form.Label>
                  <Form.Control
                    type="datetime-local"
                    name="fecha_fin"
                    value={form.fecha_fin}
                    onChange={handleChange}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>

              <Col md={2}>
                <Form.Group className="mb-3">
                  <Form.Label>Prioridad</Form.Label>
                  <Form.Control
                    type="number"
                    name="prioridad"
                    value={form.prioridad}
                    onChange={handleChange}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>

              <Col md={2}>
                <Form.Group className="mb-3">
                  <Form.Label>Tipo</Form.Label>
                  <Form.Select
                    name="tipo"
                    value={form.tipo}
                    onChange={handleChange}
                    disabled={saving}
                  >
                    <option value="general">General</option>
                    <option value="por_comercio">Por comercio</option>
                    <option value="por_sucursal">Por sucursal</option>
                    <option value="por_zona">Por zona</option>
                    <option value="evento_especial">Evento especial</option>
                  </Form.Select>
                </Form.Group>
              </Col>
            </Row>

            {form.tipo === "por_comercio" && (
              <Card className="mb-4 border">
                <Card.Header className="bg-light">
                  <div className="d-flex justify-content-between align-items-center">
                    <strong>Comercios asignados a la campaña</strong>

                    <span className="badge bg-primary">
                      {form.comercios_ids.length} seleccionados
                    </span>
                  </div>
                </Card.Header>

                <Card.Body>
                  <p className="text-muted small">
                    Seleccioná los comercios en los que estará
                    disponible esta campaña.
                  </p>

                  {loadingComercios ? (
                    <div className="text-center py-3">
                      <Spinner animation="border" size="sm" />
                      <p className="mt-2 mb-0">
                        Cargando comercios...
                      </p>
                    </div>
                  ) : errorComercios ? (
                    <Alert variant="danger">
                      {errorComercios}

                      <Button
                        type="button"
                        size="sm"
                        variant="outline-danger"
                        className="ms-2"
                        onClick={cargarComercios}
                      >
                        Reintentar
                      </Button>
                    </Alert>
                  ) : (
                    <>
                      <Row className="mb-3 align-items-center">
                        <Col md={6}>
                          <Form.Control
                            type="text"
                            placeholder="Buscar comercio, CUIT o domicilio..."
                            value={filtroComercios}
                            onChange={(e) =>
                              setFiltroComercios(e.target.value)
                            }
                            disabled={saving}
                          />
                        </Col>

                        <Col md={6}>
                          <div className="d-flex gap-2 mt-2 mt-md-0">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline-primary"
                              onClick={seleccionarTodosComercios}
                              disabled={saving}
                            >
                              Seleccionar visibles
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              variant="outline-secondary"
                              onClick={quitarTodosComercios}
                              disabled={saving}
                            >
                              Quitar todos
                            </Button>
                          </div>
                        </Col>
                      </Row>

                      <div
                        className="border rounded p-3"
                        style={{
                          maxHeight: 320,
                          overflowY: "auto",
                        }}
                      >
                        {comerciosFiltrados.length === 0 ? (
                          <p className="text-muted mb-0">
                            No se encontraron comercios.
                          </p>
                        ) : (
                          <Row>
                            {comerciosFiltrados.map((comercio) => (
                              <Col
                                md={6}
                                lg={4}
                                key={comercio.id}
                                className="mb-3"
                              >
                                <Form.Check
                                  type="checkbox"
                                  id={`comercio-${comercio.id}`}
                                  checked={form.comercios_ids.includes(
                                    String(comercio.id)
                                  )}
                                  onChange={() =>
                                    toggleComercio(comercio.id)
                                  }
                                  disabled={saving}
                                  label={
                                    <div>
                                      <strong>
                                        {comercio.nombre_fantasia ||
                                          comercio.razon_social ||
                                          `Comercio ${comercio.id}`}
                                      </strong>

                                      <div className="small text-muted">
                                        {comercio.domicilio || ""}
                                      </div>

                                      {(
                                        comercio.estado !== "activo" ||
                                        comercio.habilitado === false
                                      ) && (
                                          <span className="small text-warning">
                                            Comercio no operativo
                                          </span>
                                        )}
                                    </div>
                                  }
                                />
                              </Col>
                            ))}
                          </Row>
                        )}
                      </div>

                      {form.estado === "activa" &&
                        form.comercios_ids.length === 0 && (
                          <Alert variant="warning" className="mt-3 mb-0">
                            Debés seleccionar al menos un comercio
                            para activar esta campaña.
                          </Alert>
                        )}
                    </>
                  )}
                </Card.Body>
              </Card>
            )}

            {form.tipo === "general" && (
              <Alert variant="info">
                Esta campaña estará disponible para todos los
                comercios que no tengan una campaña específica
                activa y vigente.
              </Alert>
            )}


            <div className="d-flex gap-2">
              <Button
                type="submit"
                variant="primary"
                disabled={
                  saving ||
                  (isEdit && !campaniaCargada) ||
                  (
                    form.tipo === "por_comercio" &&
                    (loadingComercios || Boolean(errorComercios))
                  )
                }
              >
                {saving ? "Guardando..." : "Guardar"}
              </Button>

              <Button
                type="button"
                variant="outline-secondary"
                disabled={saving}
                onClick={() => navigate("/fidelizacion/campanias")}
              >
                Volver
              </Button>
            </div>
          </Form>
        </Card.Body>
      </Card>
    </Container>
  );
};

export default CampaniaForm;