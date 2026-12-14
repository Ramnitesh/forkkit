"use client";

import { Fragment } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ProductIdentity, ProductPrice, ProductStock, productActions } from "./product-cells";
import { CategoryHeading, EmptyCategory } from "./category-heading";
import RowActions from "@/components/common/row-actions";

const HEAD = "px-4 text-[11px] font-semibold uppercase tracking-wide";

export function ProductTable({ groups, identity, actionProps, openEdit, openNewInCat, addDisabled, labels }) {
  const { salonMode, stockMode } = identity;
  const span = stockMode ? 4 : 3;

  return (
    <div className="hidden overflow-x-auto lg:block">
      <Table className="min-w-full">
        <TableHeader className="bg-muted">
          <TableRow>
            <TableHead className={HEAD} scope="col">{salonMode ? "Service" : "Product"}</TableHead>
            {stockMode && <TableHead className={HEAD} scope="col">Stock</TableHead>}
            <TableHead className={`${HEAD} text-right`} scope="col">Price</TableHead>
            <TableHead className={`${HEAD} text-right`} scope="col">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group) => (
            <Fragment key={group.category?.id || "uncategorised"}>
              <TableRow className="bg-muted/70 hover:bg-muted/70">
                <TableCell colSpan={span} className="px-4 py-2">
                  <CategoryHeading group={group} onAdd={openNewInCat} addDisabled={addDisabled} />
                </TableCell>
              </TableRow>

              {group.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={span} className="px-4 py-4">
                    <EmptyCategory group={group} onAdd={openNewInCat} labels={labels} />
                  </TableCell>
                </TableRow>
              )}

              {group.rows.map((product) => (
                <TableRow
                  key={product.id}
                  onClick={() => openEdit(product)}
                  className="cursor-pointer transition-colors hover:bg-muted/80"
                >
                  <TableCell className="px-4 py-3">
                    <ProductIdentity product={product} {...identity} />
                  </TableCell>
                  {stockMode && (
                    <TableCell className="px-4 py-3">
                      <ProductStock product={product} stockMode={stockMode} />
                    </TableCell>
                  )}
                  <TableCell className="px-4 py-3 text-right">
                    <ProductPrice product={product} />
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <RowActions label={`Actions for ${product.name}`} actions={productActions(product, actionProps)} />
                  </TableCell>
                </TableRow>
              ))}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
