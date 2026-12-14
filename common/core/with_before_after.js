/**
 * Support `before` and `after` hooks in the components registration.
 * It patches _register and _addSingle methods of the container.
 */

module.exports = withBeforeAfter;

function withBeforeAfter(container) {
    const prev_register = container._register.bind(container);
    const prev_addSingle = container._addSingle.bind(container);

    container._register = _register.bind(container);
    container._addSingle = _addSingle.bind(container);
    container.beforeRegister = beforeRegister.bind(container);
    container.afterRegister = afterRegister.bind(container);

    const _before = [];
    const _after = [];

    function _register(factory, dependenciesOrName, name, _direct) {
        if (typeof dependenciesOrName === 'string') {
            name = dependenciesOrName;
        }

        const dependencies = typeof dependenciesOrName === 'string' ? undefined : dependenciesOrName;

        // process _before[config](factory.config)
        for (const fixture of _before) {
            fixture(container, factory, dependencies, name);
        }

        return prev_register(factory, dependenciesOrName, name, _direct);
    }

    function _addSingle(name, ref, direct) {
        prev_addSingle(name, ref, direct);

        // process _after[graceful_shutdown](ref.shutdown)
        for (const fixture of _after) {
            fixture(container, ref, name);
        }
    }

    function beforeRegister(fn) {
        _before.push(fn);

        return container;
    }

    function afterRegister(fn) {
        _after.push(fn);

        return container;
    }

    return container;
}
