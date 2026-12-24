import React, { useState } from "react";

import {
  Alert,
  Badge,
  Button,
  Form,
  Modal,
  Spinner,
  Table,
} from "react-bootstrap";

const API_URL = process.env.REACT_APP_API_URL;


/*
 * Formatear fechas.
 */

const formatDate = (value, emptyText = "-") => {

  if (!value) return emptyText;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return emptyText;
  }

  return date.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

};


/*
 * Validar últimos cuatro caracteres.
 */

const sufijoValido = (value) => {

  return /^[0-9A-F]{4}$/.test(value);

};


/*
 * Configuración visual de estados.
 */

const getEstadoConfig = (estado) => {

  switch (estado) {

    case "disponible":

      return {
        label: "Disponible",
        variant: "success",
      };

    case "usado":
    case "canjeado":

      return {
        label: "Canjeado",
        variant: "secondary",
      };

    case "vencido":

      return {
        label: "Vencido",
        variant: "warning",
      };

    case "anulado":

      return {
        label: "Anulado",
        variant: "danger",
      };

    case "cancelado":

      return {
        label: "Cancelado",
        variant: "danger",
      };

    case "generado":

      return {
        label: "Generado",
        variant: "info",
      };

    default:

      return {
        label: estado || "Desconocido",
        variant: "dark",
      };

  }

};


const BuscarCuponModal = ({
  show,
  onHide,
  onSelect,
}) => {

  const [sufijo, setSufijo] = useState("");

  const [cupones, setCupones] = useState([]);

  const [loading, setLoading] = useState(false);

  const [
    busquedaRealizada,
    setBusquedaRealizada,
  ] = useState(false);

  const [error, setError] = useState("");


  /*
   * Limpiar resultados cuando cambia
   * el código ingresado.
   */

  const handleChange = (e) => {

    const value = e.target.value
      .toUpperCase()
      .trim();

    setSufijo(value);

    setCupones([]);

    setBusquedaRealizada(false);

    setError("");

  };


  /*
   * Buscar todos los cupones coincidentes.
   */

  const handleBuscar = async (e) => {

    e.preventDefault();

    if (loading) return;

    setError("");

    setCupones([]);

    setBusquedaRealizada(false);

    if (!sufijoValido(sufijo)) {

      setError(
        "Ingresá exactamente los últimos 4 caracteres del código"
      );

      return;

    }

    try {

      setLoading(true);

      const params = new URLSearchParams({
        sufijo,
      });

      const response = await fetch(
        `${API_URL}/fidelizacion/admin/cupones/busqueda-rapida?${params.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.ok) {

        setError(
          data.message ||
          "No se pudieron buscar los cupones"
        );

        return;

      }

      setCupones(
        Array.isArray(data.data)
          ? data.data
          : []
      );

      setBusquedaRealizada(true);

    } catch (err) {

      console.error(
        "[BuscarCuponModal handleBuscar]",
        err
      );

      setError(
        "Error de conexión al buscar cupones"
      );

    } finally {

      setLoading(false);

    }

  };


  /*
   * Determinar si un cupón puede seleccionarse.
   */

  const puedeSeleccionarCupon = (cupon) => {

    if (!cupon) return false;

    if (
      cupon.puede_seleccionar !== true ||
      cupon.estado !== "disponible" ||
      !cupon.codigo_validacion
    ) {

      return false;

    }

    if (
      cupon.fecha_vencimiento &&
      new Date(cupon.fecha_vencimiento).getTime() <
        Date.now()
    ) {

      return false;

    }

    return true;

  };


  /*
   * Seleccionar un cupón disponible.
   */

  const handleSeleccionar = (cupon) => {

    if (loading) return;

    if (!puedeSeleccionarCupon(cupon)) {

      setError(
        "Este cupón no está disponible para canjear"
      );

      return;

    }

    onSelect(cupon);

  };


  /*
   * Contadores.
   */

  const totalDisponibles = cupones.filter(
    puedeSeleccionarCupon
  ).length;

  const totalNoDisponibles =
    cupones.length - totalDisponibles;


  return (

    <Modal
      show={show}
      onHide={loading ? undefined : onHide}
      size="xl"
      centered
      backdrop="static"
      keyboard={!loading}
    >

      <Modal.Header closeButton={!loading}>

        <Modal.Title>

          Búsqueda rápida de cupones

        </Modal.Title>

      </Modal.Header>


      <Modal.Body>

        <p className="text-muted mb-3">

          Ingresá los últimos cuatro caracteres
          del código de validación.

        </p>


        {error && (

          <Alert variant="danger">

            {error}

          </Alert>

        )}


        <Form onSubmit={handleBuscar}>

          <div className="d-flex gap-2 align-items-end">

            <Form.Group>

              <Form.Label>

                Últimos 4 caracteres

              </Form.Label>

              <Form.Control
                type="text"
                value={sufijo}
                onChange={handleChange}
                maxLength={4}
                placeholder="Ej: 8781"
                autoFocus
                autoComplete="off"
                spellCheck={false}
                disabled={loading}
                className="text-uppercase fw-bold fs-5"
                style={{
                  maxWidth: "220px",
                  letterSpacing: "3px",
                }}
              />

            </Form.Group>


            <Button
              type="submit"
              variant="primary"
              disabled={
                loading ||
                !sufijoValido(sufijo)
              }
            >

              {loading ? (

                <>

                  <Spinner
                    animation="border"
                    size="sm"
                    className="me-2"
                  />

                  Buscando...

                </>

              ) : (

                "Buscar cupones"

              )}

            </Button>

          </div>

        </Form>


        <hr />


        {busquedaRealizada && (

          <>

            {cupones.length === 0 ? (

              <Alert
                variant="warning"
                className="mb-0"
              >

                No se encontraron cupones que
                finalicen en{" "}

                <strong>{sufijo}</strong>.

              </Alert>

            ) : (

              <>

                <div className="d-flex flex-wrap gap-2 mb-3">

                  <Badge bg="primary">

                    Total encontrados: {cupones.length}

                  </Badge>

                  <Badge bg="success">

                    Disponibles: {totalDisponibles}

                  </Badge>

                  <Badge bg="secondary">

                    No disponibles: {totalNoDisponibles}

                  </Badge>

                </div>


                {totalDisponibles === 0 && (

                  <Alert variant="warning">

                    Se encontraron cupones coincidentes,
                    pero ninguno está disponible para canjear.

                  </Alert>

                )}


                <div
                  className="table-responsive"
                  style={{
                    maxHeight: "450px",
                    overflowY: "auto",
                  }}
                >

                  <Table
                    bordered
                    hover
                    size="sm"
                    className="align-middle"
                  >

                    <thead className="table-light">

                      <tr>

                        <th>Número cupón</th>

                        <th>Código validación</th>

                        <th>Cliente</th>

                        <th>Teléfono</th>

                        <th>Premio</th>

                        <th>Comercio origen</th>

                        <th>Emisión</th>

                        <th>Vencimiento</th>

                        <th>Estado</th>

                        <th>Fecha canje</th>

                        <th>Acción</th>

                      </tr>

                    </thead>


                    <tbody>

                      {cupones.map((cupon) => {

                        const seleccionable =
                          puedeSeleccionarCupon(cupon);

                        const estadoVisual =
                          cupon.estado_busqueda === "disponible" &&
                          cupon.fecha_vencimiento &&
                          new Date(cupon.fecha_vencimiento).getTime() <
                            Date.now()
                            ? "vencido"
                            : cupon.estado_busqueda ||
                              cupon.estado;

                        const estadoConfig =
                          getEstadoConfig(estadoVisual);

                        return (

                          <tr
                            key={cupon.id}
                            className={
                              seleccionable
                                ? ""
                                : "table-secondary"
                            }
                            onDoubleClick={
                              seleccionable
                                ? () =>
                                  handleSeleccionar(cupon)
                                : undefined
                            }
                            style={{
                              cursor: seleccionable
                                ? "pointer"
                                : "not-allowed",
                            }}
                            title={
                              seleccionable
                                ? "Doble clic para seleccionar"
                                : "Este cupón no está disponible"
                            }
                          >

                            <td className="text-nowrap">

                              {cupon.numero_cupon}

                            </td>


                            <td className="text-nowrap">

                              <span>

                                {cupon.codigo_validacion?.slice(
                                  0,
                                  -4
                                )}

                              </span>

                              <strong className="text-primary">

                                {cupon.codigo_validacion?.slice(
                                  -4
                                )}

                              </strong>

                            </td>


                            <td>

                              {cupon.cliente?.nombre || "-"}

                            </td>


                            <td className="text-nowrap">

                              {cupon.cliente?.telefono || "-"}

                            </td>


                            <td>

                              {cupon.premio?.nombre || "-"}

                            </td>


                            <td>

                              {cupon.comercio?.nombre_fantasia ||
                                "-"}

                            </td>


                            <td className="text-nowrap">

                              {formatDate(cupon.fecha_emision)}

                            </td>


                            <td className="text-nowrap">

                              {formatDate(
                                cupon.fecha_vencimiento,
                                "Sin vencimiento"
                              )}

                            </td>


                            <td>

                              <Badge bg={estadoConfig.variant}>

                                {estadoConfig.label}

                              </Badge>

                            </td>


                            <td className="text-nowrap">

                              {cupon.canje?.estado === "confirmado"
                                ? formatDate(cupon.canje.fecha_canje)
                                : "-"}

                            </td>


                            <td>

                              <Button
                                type="button"
                                variant={
                                  seleccionable
                                    ? "outline-primary"
                                    : "outline-secondary"
                                }
                                size="sm"
                                disabled={!seleccionable}
                                onClick={(e) => {

                                  e.stopPropagation();

                                  handleSeleccionar(cupon);

                                }}
                              >

                                {
                                  seleccionable
                                    ? "Seleccionar"
                                    : "No disponible"
                                }

                              </Button>

                            </td>

                          </tr>

                        );

                      })}

                    </tbody>

                  </Table>

                </div>


                <small className="text-muted">

                  Solamente los cupones disponibles
                  pueden seleccionarse mediante doble clic
                  o presionando el botón Seleccionar.

                </small>

              </>

            )}

          </>

        )}


        {!busquedaRealizada && !loading && (

          <div className="text-center text-muted py-4">

            Ingresá los últimos cuatro caracteres
            para buscar cupones.

          </div>

        )}

      </Modal.Body>


      <Modal.Footer>

        <Button
          variant="outline-secondary"
          onClick={onHide}
          disabled={loading}
        >

          Cerrar

        </Button>

      </Modal.Footer>

    </Modal>

  );

};

export default BuscarCuponModal;