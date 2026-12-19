FROM odoo:17
# switch to the administrator user to install software
USER root
# trimesh = the library the module uses to read STL files
RUN pip3 install --no-cache-dir trimesh
# switch back to the normal Odoo user
USER odoo