/**
 * Some of the service components have the state ready or not.
 * E.g., connection to RabbitMQ, or listening of HTTP server.
 * Units are such components.
 * Some units depend on another one.
 * Readiness status of the dependant depends on both the state of dependency and/or its own state.
 *
 * Service Unit (AKA Unit) interface:
 *   - start()
 *   - stop()
 *   - is_unit = true, to mark the component as unit
 *   - unitDependencies is optional array of unit dependencies
 *   It's called by Service Controller.
 *
 * Unit Controller interface has methods:
 *   - onStart(record)
 *   - onStop(record)
 *   It's triggered by the units.
 *
 * Service Controller interface has methods:
 *   - checkUnit()
 *   - start()
 *   - stop()
 *   - isReady(): bool
 *   It's triggered by
 *     - bootstrap
 *     - graceful_shutdown (internally)
 *     - readiness route for k8s
 *
 *   TODO: implement features
 *   A feature is a set of units that should be able to turn on/off in runtime.
 *   Or maybe just change some other their state?
 *   There should be a manager to persist the state of features.
 *   E.g., HashiCorp Consul can be used to manage feature states (feature flags) across distributed Node.js services.
 */

const STOPPED = 'stopped';
const STARTING = 'starting';
const STOPPING = 'stopping';
const READY = 'ready';


function serviceCtrl(container, log) {
    const records = [];

    function _startUnit(rec) {
        if (rec.status !== STOPPED) return;
        rec.status = STARTING;
        if (rec.unit.start)
            rec.unit.start();
        else
            ctrl.onStart(rec);
    }

    function _stopUnit(rec) {
        if (rec.status !== READY) return;
        rec.status = STOPPING;
        if (rec.unit.stop)
            rec.unit.stop();
        else
            ctrl.onStop(rec);
    }

    const ctrl = {
        start() {
            process.on('unhandledRejection', (reason) => {
                const error = reason instanceof Error ? reason : new Error('Unhandled rejection');
                log.error('Unhandled error in process:', error);
                ctrl.stop(1);
            });

            process.once('SIGTERM', () => {
                ctrl.stop(0);
            });

            process.once('SIGINT', () => {
                ctrl.stop(0);
            });

            for (const rec of records) {
                if (!rec.dependencies) {
                    _startUnit(rec);
                }
            }
        },
        stop() {
            for (const rec of records) {
                if (!rec.dependants) {
                    _stopUnit(rec);
                }
            }
        },
        isReady() {
            for (const rec of records) {
                if (rec.status !== READY) {
                    return false;
                }
            }
            return true;
        },

        onStart(rec) {
            if (rec.status === READY) return;
            rec.status = READY;
            log.info(`Unit ${rec.name} started.`);
            if (rec.dependants) {
                for (const r of rec.dependants) {
                    let ready = true;
                    if (r.dependencies) {
                        for (const dep of r.dependencies) {
                            if (dep?.status !== READY) {
                                ready = false;
                                break;
                            }
                        }
                    }
                    if (ready) _startUnit(r);
                }
            }
        },

        onStop(rec) {
            if (rec.status === STOPPED) return;
            rec.status = STOPPED;
            log.info(`Unit ${rec.name} stopped.`);
            if (rec.dependencies) {
                for (const r of rec.dependencies) {
                    let stopped = true;
                    if (r?.dependants) {
                        for (const dep of r.dependants) {
                            if (dep.status !== STOPPED) {
                                stopped = false;
                                break;
                            }
                        }
                    }
                    if (stopped) _stopUnit(r);
                }
            }
        },

        checkUnit(_container, ref, name) {
            if (ref?.is_unit) {
                ctrl.addUnit(ref, name);
            }
        },

        addUnit(unit, _name) {
            const name = _name ?? unit.__name ?? unit.name;

            if (!name) {
                log.error("Can't get the unit name.");
                return false;
            }

            const record = {
                name,
                status: STOPPED,
                unit,
                dependencies: unit.unitDependencies,
            };

            records.push(record);

            if (record.dependencies) {
                for (let iDep in record.dependencies) {
                    const dependsOn = record.dependencies[iDep];
                    let dependsOnUnit;
                    if (typeof dependsOn === 'string') {
                        dependsOnUnit = container[dependsOn];
                        if (!dependsOnUnit) {
                            log.error(`Can't find ${dependsOn} in container.`);
                            return false;
                        }
                    } else {
                        dependsOnUnit = dependsOn;
                    }

                    const rec = dependsOnUnit._unitRecord;

                    if (!rec) {
                        log.error(`Can't add ${name} unit because its dependency ${dependsOn} is not a valid unit.`);
                        record.dependencies[iDep] = null;
                        return false;
                    }

                    record.dependencies[iDep] = rec;

                    if (!rec.dependants) rec.dependants = [];
                    rec.dependants.push(record);
                }
            }

            unit._serviceCtrl = ctrl;
            unit._unitRecord = record;

            return true;
        }
    }

    return ctrl;
}

module.exports = serviceCtrl;
