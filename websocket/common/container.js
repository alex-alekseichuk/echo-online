/**
 * IoC/DI container.
 * - registration:
 *      1. injection,
 *      2. instantiation,
 *      3. add result as a reference into container
 * - injection:
 *      1. collect all the dependencies/arguments for
 *          - the factory function
 *          - or the Class constructor
 *      2. call the function or create an instance of the class
 * - add reference (direct or proxy), default is direct
 *
 * Proxy reference:
 *   - can declare and use dependency before its definition
 *   - can be exchanged in runtime.
 */
const {isPromise, toSnake, toCamel} = require('./utils');

const reIsClass = RegExp('^class ');

module.exports = {
  createContainer,
};

/**
 * Create root container.
 * @return {Object} Context interface
 */
function createContainer(options) {
  const _options = {
    direct: true, // add ref directly, by default
    autoProxy: false, // add proxy on absent dependency
    strict: true, // throw error on absent dependency or failed instance creation
    naming: 'none', // none, snake, camel
  };

  if (options) {
    Object.assign(_options, options);
  }

  return {
    _options,

    /**
     * Create one more container based on current one.
     * It's for narrow functionality, authorized, scoped or customized container.
     * Basically, there is the root container with common dependencies.
     * There would be scoped child container with specific implementations.
     * There would be data child container with specific data but use parent container dependencies.
     *
     * @param {Object} [dependencies] - A set of custom dependencies for a new container
     * @return {Object} Cloned child container
     */
    clone(dependencies) {
      const container = Object.create(this);

      if (dependencies) {
        Object.assign(container, dependencies);
      }

      return container;
    },

    register(factory, dependencies) {
      return this._register(factory, dependencies);
    },
    registerAs(factory, dependenciesOrName, name) {
      return this._register(factory, dependenciesOrName, name);
    },
    registerDirectly(factory, dependencies) {
      return this._register(factory, dependencies, undefined, true);
    },
    registerDirectlyAs(factory, dependenciesOrName, name) {
      return this._register(factory, dependenciesOrName, name, true);
    },
    registerProxy(factory, dependencies) {
      return this._register(factory, dependencies, undefined, false);
    },
    registerProxyAs(factory, dependenciesOrName, name) {
      return this._register(factory, dependenciesOrName, name, false);
    },

    /**
     * Add a reference directly.
     *
     * @param {string} name - The name of the dependency
     * @param {Object} ref - The service to be added to the container
     * @return {Object} Current container
     */
    addDirectly(name, ref) {
      return this.addRef(name, ref, true);
    },

    addProxy(name, ref) {
      return this.addRef(name, ref, false);
    },

    /**
     * Add the reference to be used as dependency.
     * There are 2 kinds of references for objects: direct and proxy (by default).
     * There is direct only for on-objects like functions, strings, numbers.
     * Direct means saving the reference directly,
     * and the proxy means saving the reference as a proxy object.
     * The proxy dependency may be updated after being linked/used by some other object.
     * Besides, you can override it in child container.
     *
     * @param {string} name - The name of the dependency
     * @param {Object} ref - The value/function/object to be added to the container
     * @param {boolean} _direct - if true, the reference is added directly w/o proxy
     * @return {Object} Current container
     */
    addRef(name, ref, _direct) {
      const direct = typeof _direct !== 'undefined' ? _direct : this._options.direct;
      const _name = this._correctName(name);

      if (!Object.prototype.hasOwnProperty.call(this, _name)) {
        if (typeof ref !== 'object' || direct) {
          this[_name] = ref;

          return this;
        }

        const proxy = Object.create(ref);

        proxy.__proxy = true;
        this[_name] = proxy;

        return this;
      }

      const existing = this[_name];

      if (existing.__proxy) {
        Object.setPrototypeOf(existing, ref);

        return this;
      }

      this[_name] = ref;

      return this;
    },

    _correctName(name) {
      switch (this._options.naming) {
        case 'snake':
          return toSnake(name);
        case 'camel':
          return toCamel(name);
        default: // none
          return name;
      }
    },

    /**
     * Inject arguments into factory function by their names.
     * Dependencies are getting from the container or from dependencies parameter.
     *
     * @param {function|Class} factory - Function or Class to instantiate the instance with all dependencies
     * @param {Object} [dependencies] - Object with custom dependencies to override dependencies from the container
     * @return {Object} Returned by factory function
     */
    inject(factory, dependencies) {
      if (!factory || typeof factory !== 'function') {
        return null;
      }

      let names = factory.__dependencies;

      const isClass = !!factory.toString().match(reIsClass);

      if (isClass) {
        names = names || getClassConstructorArgs(factory);

        if (!names) {
          return null;
        }

        const args = this._injectArgs(names, dependencies, factory.__name ?? factory.name);

        return new factory(...args);
      }

      names = names || getFuncArgs(factory);

      if (!names) {
        return null;
      }

      return factory.apply(this, this._injectArgs(names, dependencies, factory.__name ?? factory.name));
    },

    _injectArgs(names, dependencies, custom_name) {
      const self = this;

      return names.map((name) => {
        let optional = false;

        if (name[0] === '_') {
          name = name.slice(1);
          optional = true;
        }

        if (dependencies && typeof dependencies[name] !== 'undefined') {
          return dependencies[name];
        }

        if (name === 'container') {
          return self;
        }

        if (name === 'name') {
          return self[name] ?? custom_name;
        }

        if (typeof self[name] !== 'undefined') {
          return self[name];
        }

        if (optional || name === 'options') {
          return undefined;
        }

        if (self._options?.autoProxy || dependencies?.autoProxy) {
          self._getLogger().warn(`Auto-proxy dependency: ${name}`);
          self.addProxy(name, {});

          return self[name];
        }

        self._failOrWarning(`Can't inject dependency: ${name}`);

        return undefined;
      });
    },

    /**
     * Instantiates the instance with dependencies and add it to the container.
     *
     * @param {any} factory - Function to instantiate the instance with all dependencies
     * @param {Object} [dependenciesOrName] - Object with custom dependencies to override dependencies from the container
     * @param {string} [name] - Custom name to use instead of original one
     * @param {boolean} _direct - if true, the reference is added directly w/o proxy
     * @return {Object} Current container
     */
    _register(factory, dependenciesOrName, name, _direct) {
      const self = this;

      const direct = typeof _direct !== 'undefined' ? _direct : this._options.direct;

      if (typeof dependenciesOrName === 'string') {
        name = dependenciesOrName;
      }

      const dependencies = typeof dependenciesOrName === 'string' ? undefined : dependenciesOrName;

      if (typeof factory !== 'function') {
        if (name) {
          self._add(name, factory, direct);
        } else if (factory.__name) {
          self._add(factory.__name, factory, direct);
        } else if (factory.__components) {
          self._add(null, factory, direct);
        }

        return self;
      }

      const ref = this.inject(factory, dependencies);

      const _name = name || factory.__name || factory.name;

      if (!ref) {
        self._failOrWarning(`Can't instantiate ${_name}`);

        return self;
      }

      if (isPromise(ref)) {
        // const _name = name || factory.__name || factory.name;

        return ref
            .then((instance) => {
              if (instance) {
                self._add(_name, instance, direct);
              } else {
                self._failOrWarning(`Can't instantiate ${_name}`);
              }

              return self;
            })
            .catch((err) => {
              self._failOrWarning(`Can't instantiate ${_name}: ${err.message}`);

              return self;
            });
      }

      this._add(_name, ref, direct);

      return self;
    },

    /**
     * Add single component or a set of interfaces from __components property
     * @param {string} name - the name of single component
     * @param {Object} ref - main component
     * @param {boolean} direct - if true, the reference is added directly w/o proxy
     * @private
     */
    _add(name, ref, direct) {
      if (ref && ref.__components) {
        for (const [
          key,
          value,
        ] of Object.entries(ref.__components)) {
          this._addSingle(key, value, direct);
        }

        return;
      }

      if (name) {
        this._addSingle(name, ref, direct);
      }
    },

    _addSingle(name, ref, direct) {
      this.addRef(name, ref, direct);
    },

    _getLogger() {
      const log = this.logger || this.log;

      return log?.error ? log : console;
    },

    _failOrWarning(message) {
      if (this._options.strict) {
        this._getLogger().error(message);

        throw new Error(message);
      } else {
        this._getLogger().warn(message);
      }
    },
  };
}

const reRemoveBlockComment = RegExp('\\/\\*[\\s\\S]*?\\*\\/', 'g'); // Remove comments of the form /* ... */
const reRemoveLineComment = RegExp('\\/\\/(.)*', 'g'); // Removing comments of the form //
const reRemoveBody = RegExp('{[\\s\\S]*}'); // Remove body of the function { ... }
const reRemoveArrow = RegExp('=>', 'g'); // removing '=>' if func is arrow function

/**
 * Get arguments names of the function.
 * @param {function} func - target function
 * @return {Array} arrays of args names
 */
function getFuncArgs(func) {
  const str = func.toString()
      .replace(reRemoveBlockComment, '') // Remove comments of the form /* ... */
      .replace(reRemoveLineComment, '') // Removing comments of the form //
      .replace(reRemoveBody, '') // Remove body of the function { ... }
      .replace(reRemoveArrow, '') // removing '=>' if func is arrow function
      .trim();

  // Start parameter names after first '('
  const start = str.indexOf('(') + 1;

  // End parameter names is just before last ')'
  const end = str.length - 1;

  return getArgs(str.substring(start, end));
}

const reGetConstructor = new RegExp('constructor\\(([^)]*)\\)\\s*\\{');

function getClassConstructorArgs(clazz) {
  const match = clazz.toString().match(reGetConstructor);

  if (!match || match.length < 2) {
    const parentClass = Object.getPrototypeOf(clazz);
    if (!parentClass) return null;
    return getClassConstructorArgs(parentClass);
  }

  return getArgs(match[1].trim());
}

const reRemoveDefault = RegExp('=[\\s\\S]*', 'g');

function getArgs(str) {
  return str.split(',')
      .map((element) => element.replace(reRemoveDefault, '').trim())
      .filter((element) => element.length > 0);
}

