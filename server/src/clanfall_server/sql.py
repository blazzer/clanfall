"""Turn a t-string into a parameterized SQL statement."""

from string.templatelib import Template


def sql(template: Template) -> tuple[str, tuple[object, ...]]:
    """Return SQL with ``?`` placeholders and the interpolated values.

    Values stay in the parameter tuple. They are never formatted into the
    statement text.
    """
    if not isinstance(template, Template):
        raise TypeError("template must be a Template")
    sql = '?'.join(template.strings)
    return sql, template.values
