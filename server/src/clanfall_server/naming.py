"""Player-name rule, enforced by a descriptor."""
import re
from typing import overload

class Name:
    """3–6 ASCII letters, stored upper-cased on a private attribute."""

    public_name: str
    private_name: str

    def __set_name__(self, owner: type[object], name: str) -> None:
        self.public_name = name
        self.private_name = "_" + name

    @overload
    def __get__(self, obj: None, objtype: type[object] | None = None) -> Name: ...
    
    @overload 
    def __get__(self, obj: object, objtype: type[object] | None = None) -> str: ...
 

    def __get__(self, obj: object | None, objtype: type[object] | None = None) -> object:
        if obj is None:
            return self
        return getattr(obj, self.private_name)

    def __set__(self, obj: object, value: object) -> None:
        object.__setattr__(obj, self.private_name, normalize_name(value))


def normalize_name(value: object) -> str:
    """Return the upper-case form of a 3–6 letter name."""
    if (value is None) or (not isinstance(value, str)):
        raise TypeError("Name must be a non-empty string")
    if not re.match(r'^[A-Za-z]{3,6}$', value):
        raise ValueError("Name must be 3–6 letters, but got %r" % value)
    return str(value).upper()
